// =====================================================================
// Fonction edge « journal » — étape 101
// Envoie la file journal_queue (sql/etape101.sql) au journal du dashboard nuagepean : POST /api/v1/journal.
//
// Appels :
//   POST { action: "flush" }   pg_cron toutes les 5 minutes → secret partagé (en-tête x-push-secret = PUSH_CRON_SECRET)
//                              → { ok, sent, error? }. Toujours 200 si le secret est bon : dashboard injoignable ou clé
//                              absente = les événements restent dans la file (3 jours au plus).
//   GET                        { ok, function, version, ready } (ready : la clé est présente ; jamais sa valeur)
//
// Variables : DASHBOARD_API_KEY (clé d'API de Vocab, secrets/.env ; jamais écrite dans un log ni une réponse),
//   DASHBOARD_URL (défaut https://dashboard.nuagepean.fr), PUSH_CRON_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const VERSION = "101";
const BATCH = 50;        // maximum accepté par le dashboard en un appel
const MAX_BATCHES = 5;   // 250 événements par passage : sous la limite de 300 par minute du dashboard
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const KEY = env("DASHBOARD_API_KEY");
const SECRET = env("PUSH_CRON_SECRET");
const URL_JOURNAL = (env("DASHBOARD_URL") || "https://dashboard.nuagepean.fr").replace(/\/+$/, "") + "/api/v1/journal";

const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

type Ev = { id: number; level: string; action: string; message: string; user_email: string | null; details: unknown };

// null = envoyé ; sinon la raison de l'échec (sans aucune donnée secrète).
async function send(events: Ev[]): Promise<string | null> {
  try {
    const res = await fetch(URL_JOURNAL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ events: events.map(({ id: _id, ...e }) => e) }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await res.json().catch(() => null);
    return res.ok && body?.ok === true ? null : `dashboard ${res.status}`;
  } catch (e) {
    return (e as Error)?.name === "TimeoutError" ? "dashboard trop lent" : "dashboard injoignable";
  }
}

async function flush(): Promise<Response> {
  if (!KEY) return json({ ok: false, sent: 0, error: "key_missing" });
  let sent = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await sb.rpc("journal_svc_take", { p_max: BATCH });
    if (error) return json({ ok: false, sent, error: "file illisible" });
    const events = (data ?? []) as Ev[];
    if (!events.length) break;
    const failure = await send(events);
    const { error: doneError } = await sb.rpc("journal_svc_done", { p_ids: events.map((e) => e.id), p_ok: !failure });
    if (failure) {
      console.warn("journal", failure);
      return json({ ok: false, sent, error: failure });
    }
    sent += events.length;
    if (doneError) return json({ ok: false, sent, error: "file non vidée" });
    if (events.length < BATCH) break;
  }
  return json({ ok: true, sent });
}

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ ok: true, function: "journal", version: VERSION, ready: !!KEY });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!SECRET || req.headers.get("x-push-secret") !== SECRET) return json({ error: "forbidden" }, 403);
  return await flush();
});
