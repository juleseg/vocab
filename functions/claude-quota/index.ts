// =====================================================================
// Fonction edge « claude-quota » — étape 102 (demande D-vocab-4 du dashboard nuagepean)
// Déclare au dashboard les demandes à Claude faites par les apprenants et suit celles qui attendent des crédits.
// Détail : juleseg/dashboard, contrats/vocab-limites-claude.md ; côté base : sql/etape102.sql (table claude_quota).
//
// Appels :
//   POST { action: "sync" }   pg_cron toutes les minutes, s'il y a du travail (en-tête x-push-secret = PUSH_CRON_SECRET)
//                             → { ok, declared, held, skipped, released, cancelled, rechecked, error? }
//   GET                       { ok, function, version, ready } (ready : la clé est présente ; jamais sa valeur)
//
// Règle : on ne bloque jamais un apprenant pour une panne. Clé absente, refus du dashboard ou dashboard muet plus de
// 2 minutes après la création : la demande part dans la file (« skip »).
// Variables : DASHBOARD_API_KEY (secrets/.env, jamais écrite dans un log ni une réponse), DASHBOARD_URL (défaut
//   https://dashboard.nuagepean.fr), PUSH_CRON_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const VERSION = "102";
const GRACE_MS = 2 * 60_000;
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const KEY = env("DASHBOARD_API_KEY");
const SECRET = env("PUSH_CRON_SECRET");
const API = (env("DASHBOARD_URL") || "https://dashboard.nuagepean.fr").replace(/\/+$/, "") + "/api/v1/claude";

const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

type Check = { ref: string; email: string | null; kind: string; label: string; created_at: string };
type Work = { check: Check[]; cancel: string[]; released_due: boolean; since: string | null; recheck: string[] };
type Upd = { ref: string; state: string; blocked?: string[]; next_at?: string | null; note?: string };

// Appel au dashboard : { status HTTP (0 = injoignable), corps JSON ou null }. Jamais la clé dans un message.
async function call(method: string, path: string, body?: unknown): Promise<{ st: number; data: any }> {
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${KEY}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    return { st: res.status, data: await res.json().catch(() => null) };
  } catch {
    return { st: 0, data: null };
  }
}

const tooOld = (iso: string) => Date.now() - new Date(iso).getTime() > GRACE_MS;

async function sync(): Promise<Response> {
  const { data, error } = await sb.rpc("claude_quota_svc_work", { p_max: 50 });
  if (error) return json({ ok: false, error: "file illisible" });
  const w = data as Work;
  const upd: Upd[] = [];
  const out = { ok: true, declared: 0, held: 0, skipped: 0, released: 0, cancelled: 0, rechecked: 0, error: undefined as string | undefined };
  let since: string | null = null;

  if (!KEY) {
    // Clé absente : rien n'est retenu, tout part dans la file (les « held » éventuels aussi).
    const { data: n } = await sb.rpc("claude_quota_svc_release_all");
    out.skipped = Number(n) || 0;
    out.error = "key_missing";
  } else {
    // 1. Déclarer les nouvelles demandes.
    for (const c of w.check) {
      const r = await call("POST", "/requests", {
        email: c.email || "", ref: c.ref, kind: String(c.kind).slice(0, 40), label: String(c.label || c.kind).slice(0, 200), auto_release: true,
      });
      const st = r.data?.status;
      if (r.st === 200 && st === "accepted") { upd.push({ ref: c.ref, state: "ok" }); out.declared++; }
      else if (r.st === 200 && st === "held") {
        upd.push({ ref: c.ref, state: "held", blocked: Array.isArray(r.data.blocked) ? r.data.blocked.map(String) : [], next_at: r.data.next_at ?? null });
        out.held++;
      } else if (r.st === 200 && st === "cancelled") { upd.push({ ref: c.ref, state: "skip", note: "déjà annulée sur le dashboard" }); out.skipped++; }
      else if ((r.st >= 400 && r.st < 500 && r.st !== 429) || tooOld(c.created_at)) {
        const why = r.st ? `dashboard ${r.st}` : "dashboard injoignable";
        console.warn("claude-quota", c.ref, why, "→ demande envoyée sans limite");
        upd.push({ ref: c.ref, state: "skip", note: why });
        out.skipped++;
      } else if (r.st === 0 || r.st >= 500 || r.st === 429) {
        out.error = r.st ? `dashboard ${r.st}` : "dashboard injoignable";
        break; // on réessaie à la prochaine minute (2 minutes de grâce)
      }
    }

    // 2. Demandes reparties (crédits revenus, « Relancer », admin) : toutes les 5 minutes s'il y a des « held ».
    if (w.released_due && !out.error) {
      const r = await call("GET", "/released" + (w.since ? `?since=${encodeURIComponent(w.since)}` : ""));
      if (r.st === 200 && Array.isArray(r.data)) {
        let max = w.since || "";
        for (const x of r.data) {
          if (!x?.ref) continue;
          upd.push({ ref: String(x.ref), state: "ok" });
          out.released++;
          if (x.accepted_at && String(x.accepted_at) > max) max = String(x.accepted_at);
        }
        since = max || new Date(Date.now() - 60_000).toISOString();
      } else out.error = r.st ? `released ${r.st}` : "dashboard injoignable";
    }

    // 3. Rattrapage (au plus une fois par heure et par demande) : next_at passé, toujours « held ».
    for (const ref of w.recheck) {
      if (out.error) break;
      const r = await call("GET", `/requests/${encodeURIComponent(ref)}`);
      const st = r.data?.status;
      if (r.st === 200 && st === "accepted") upd.push({ ref, state: "ok" });
      else if (r.st === 200 && st === "cancelled") upd.push({ ref, state: "gone" });
      else if (r.st === 404) upd.push({ ref, state: "skip", note: "inconnue du dashboard" });
      else if (r.st === 200 && st === "held") upd.push({ ref, state: "held", blocked: (r.data.blocked ?? []).map(String), next_at: r.data.next_at ?? null });
      else upd.push({ ref, state: "checked" });
      out.rechecked++;
    }
  }

  // 4. Annulations faites dans l'appli. Sans clé : rien à dire au dashboard.
  for (const ref of w.cancel) {
    if (KEY) {
      const r = await call("POST", `/requests/${encodeURIComponent(ref)}/cancel`);
      if (!(r.st === 200 || r.st === 404)) { out.error ??= r.st ? `cancel ${r.st}` : "dashboard injoignable"; continue; }
    }
    upd.push({ ref, state: "cancelled" });
    out.cancelled++;
  }

  if (upd.length || since) {
    const { error: e2 } = await sb.rpc("claude_quota_svc_set", { p: upd, p_since: since });
    if (e2) return json({ ...out, ok: false, error: "file non mise à jour" });
  }
  if (out.error) console.warn("claude-quota", out.error);
  return json(out);
}

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ ok: true, function: "claude-quota", version: VERSION, ready: !!KEY });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!SECRET || req.headers.get("x-push-secret") !== SECRET) return json({ error: "forbidden" }, 403);
  try {
    return await sync();
  } catch (e) {
    console.error("claude-quota", (e as Error)?.message ?? String(e));
    return json({ ok: false, error: "server" }, 500);
  }
});
