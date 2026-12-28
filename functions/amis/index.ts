// =====================================================================
// Fonction edge « amis » — étape 106 (demande D-vocab-8 du dashboard nuagepean)
// Code de profil nuagepean et amis communs à toutes les applis. Règles : juleseg/dashboard, contrats/amis.md ;
// côté base : sql/etape106.sql.
//
// Appels :
//   POST { action: "sync" }        pg_cron toutes les 5 minutes (en-tête x-push-secret = PUSH_CRON_SECRET)
//                                  → { ok, crees, retires, envoyees, error? }
//   POST { action: "mine" }        compte connecté (Authorization: Bearer <jeton de session>) : son code de profil, et ses
//                                  amitiés du dashboard appliquées tout de suite
//                                  → { ok, linked: false } ou { ok, linked: true, code, lien, changed }
//   POST { action: "add", code }   compte connecté : code de profil saisi dans l'appli
//                                  → { ok, etat, nom, changed } ou { ok: false, error }
//   GET                            { ok, function, version, ready } (ready : la clé est présente ; jamais sa valeur)
// Erreurs de « mine » et « add » (toujours 200) : non_relie, code_inconnu, soi_meme, trop_d_essais, indisponible.
//
// Le sub vient toujours de la session vérifiée par GoTrue, jamais du navigateur. Une réponse en erreur du dashboard ne
// change rien : on réessaie au passage suivant (jamais prise pour une liste vide).
// Variables : DASHBOARD_API_KEY (secrets/.env, jamais écrite dans un log ni une réponse), DASHBOARD_URL (défaut
//   https://dashboard.nuagepean.fr), PUSH_CRON_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const VERSION = "106";
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const KEY = env("DASHBOARD_API_KEY");
const SECRET = env("PUSH_CRON_SECRET");
const API = (env("DASHBOARD_URL") || "https://dashboard.nuagepean.fr").replace(/\/+$/, "") + "/api/v1/amis";

const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

type Rep = { st: number; data: any };
type Bilan = { crees: number; retires: number };

// Appel au dashboard : { status HTTP (0 = injoignable), corps JSON ou null }. Jamais la clé dans un message.
async function call(method: string, path = "", body?: unknown): Promise<Rep> {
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
const why = (r: Rep) => (r.st ? `dashboard ${r.st}` : "dashboard injoignable");
const complete = (r: Rep) => r.st === 200 && Array.isArray(r.data?.amis) && Array.isArray(r.data?.retires);

async function apply(d: { amis: unknown[]; retires: unknown[] }): Promise<Bilan | null> {
  if (!d.amis.length && !d.retires.length) return { crees: 0, retires: 0 };
  const { data, error } = await sb.rpc("amis_svc_apply", { p_amis: d.amis, p_retires: d.retires });
  if (error) console.error("amis: amis_svc_apply", error.message);
  return error ? null : (data as Bilan);
}

// Passage de 5 minutes : lire, appliquer, et ENSUITE seulement envoyer la liste complète.
async function sync(): Promise<Response> {
  if (!KEY) return json({ ok: false, error: "key_missing" });
  const r = await call("GET");
  if (!complete(r)) {
    console.warn("amis:", why(r));
    return json({ ok: false, error: why(r) });
  }
  const b = await apply(r.data);
  if (!b) return json({ ok: false, error: "base" });
  const { data: amis, error } = await sb.rpc("amis_svc_list");
  if (error || !Array.isArray(amis)) return json({ ok: false, ...b, error: "liste illisible" });
  const p = await call("PUT", "", { amis });
  if (p.st !== 200) {
    console.warn("amis: envoi,", why(p));
    return json({ ok: false, ...b, error: why(p) });
  }
  return json({ ok: true, ...b, envoyees: amis.length });
}

// Une seule personne. null : dashboard muet ou en erreur ; "ferme" : l'appli ne lui est pas ouverte dans le dashboard.
async function syncOne(sub: string): Promise<{ code: string; lien: string; changed: number } | "ferme" | null> {
  const r = await call("GET", `?sub=${encodeURIComponent(sub)}`);
  if (r.st === 404 && r.data?.error === "compte_inconnu") return "ferme";
  if (!complete(r) || !r.data.code) return null;
  const b = await apply(r.data);
  return { code: String(r.data.code), lien: String(r.data.lien ?? ""), changed: b ? b.crees + b.retires : 0 };
}

async function person(req: Request, action: string, code: unknown): Promise<Response> {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json({ ok: false, error: "forbidden" }, 401);
  const { data, error } = await sb.auth.getUser(jwt);
  if (error || !data?.user) return json({ ok: false, error: "forbidden" }, 401);
  const { data: sub, error: e2 } = await sb.rpc("amis_svc_sub", { p_user: data.user.id });
  if (e2 || !KEY) return json({ ok: false, error: "indisponible" });

  if (action === "mine") {
    if (!sub) return json({ ok: true, linked: false });
    const m = await syncOne(sub);
    if (m === "ferme") return json({ ok: true, linked: false });
    return m ? json({ ok: true, linked: true, ...m }) : json({ ok: false, error: "indisponible" });
  }

  if (!sub) return json({ ok: false, error: "non_relie" });
  const r = await call("POST", "/demandes", { sub, code: String(code ?? "").slice(0, 40) });
  if (r.st === 200 && r.data?.etat) {
    // Déjà amis dans le dashboard : l'amitié est créée ici sans attendre le prochain passage.
    const m = ["amis", "deja_amis"].includes(r.data.etat) ? await syncOne(sub) : null;
    return json({ ok: true, etat: r.data.etat, nom: String(r.data.nom ?? ""), changed: m && m !== "ferme" ? m.changed : 0 });
  }
  const err = r.data?.error;
  if (err === "compte_inconnu") return json({ ok: false, error: "non_relie" });
  if (["code_inconnu", "soi_meme", "trop_d_essais"].includes(err)) return json({ ok: false, error: err });
  console.warn("amis: demande,", why(r));
  return json({ ok: false, error: "indisponible" });
}

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ ok: true, function: "amis", version: VERSION, ready: !!KEY });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === "sync") {
      if (!SECRET || req.headers.get("x-push-secret") !== SECRET) return json({ error: "forbidden" }, 403);
      return await sync();
    }
    if (body?.action === "mine" || body?.action === "add") return await person(req, body.action, body.code);
    return json({ error: "action" }, 400);
  } catch (e) {
    console.error("amis", (e as Error)?.message ?? String(e));
    return json({ ok: false, error: "server" }, 500);
  }
});
