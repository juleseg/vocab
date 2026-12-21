// =====================================================================
// Supabase Edge Function « backup » — appli de vocabulaire, version 99
// Sauvegarde de la base : un seul fichier JSON compressé (gzip) daté, dans le bucket privé « backups ».
// (Version 52 : tables ideas et idea_rewards ajoutées à TABLES, étape 52.
//  Version 53 : tables cheer_messages, cheers, admin_threads et admin_messages ajoutées, friend_feed jamais lue, étape 53.
//  Version 54 : tables teams, team_members, team_invites, team_goals, team_weeks et team_rewards ajoutées, étape 54.
//  Version 63 : tables dict_conflicts, dict_distinct, dict_conflict_cards et dict_conflict_proposals ajoutées (faux
//  doublons du dictionnaire), dict_conflict_todo jamais lue, étape 63 ; rien d'autre ne change.
//  Version 66 : tables mod_categories, mod_members, mod_member_categories (modérateurs et rôles) et dict_conflict_ai (avis
//  de Claude sur les faux doublons) ajoutées ; mod_alert_state jamais lue (dérivée) ; « Sauvegarder maintenant » permis
//  aussi à un modérateur qui a la case « backups.act » (fonction SQL mod_perms_svc, étape 66).
//  Version 84 : table card_reports (signalements de cartes, étape 84) ajoutée ; rien d'autre ne change. À déployer
//  APRÈS claude/supabase-etape84.sql : sans la table, la sauvegarde échoue.
//  Version 99 : action « extract » pour le dashboard nuagepean (lire un compte dans une sauvegarde, sans le navigateur) ;
//  à déployer APRÈS sql/etape99.sql (fonction backup_svc_assemble).)
//
// Appels :
//   POST { action: "run", kind: "scheduled" }   passage du planificateur (pg_cron, dimanche 18:00 UTC)
//                                               → secret partagé (en-tête x-push-secret = PUSH_CRON_SECRET)
//   POST { action: "run" }                      bouton « Sauvegarder maintenant » → admin (jeton) ou modérateur avec la case
//                                               « backups.act » (étape 66) ; type « manual », 1 fois par heure au plus
//   POST { action: "extract", file }            (étape 99, jeton admin ou modo « backups.act ») comptes présents dans la
//                                               sauvegarde → { accounts: [{ user_id, identifiant, pieces }] }
//   POST { action: "extract", file, user_id }   → données de ce compte au format de admin_account_export (réimportable
//                                               par admin_account_import) ; 404 { error: "bk_no_account" } si absent
//   GET                                         { ok, function, version } (l'appli vérifie que la fonction est déployée)
//
// Réponses : 200 { ok: true, backup: { id, file_name, size_bytes, raw_bytes, accounts, cards, tables, rows, ms } }
//            409 { error: "bk_busy" }                  une sauvegarde est déjà en cours
//            429 { error: "bk_rate", wait_minutes }    « Sauvegarder maintenant » : trop tôt (1 fois par heure)
//            403 { error: "forbidden" }                ni secret, ni admin non bloqué, ni modérateur avec la case
//            500 { error: "backup_failed", message }   échec (une ligne « error » est enregistrée dans la table backups)
//
// Ce qui est sauvegardé (tables lues avec la clé de service, par paquets ; le fichier compressé est construit au fur
// et à mesure : le JSON complet n'est jamais gardé en mémoire) :
//   comptes et données : user_data, profiles, admins, devices, user_public_stats, user_status, notification_prefs
//   modérateurs et rôles (étape 66) : mod_categories (nom + cases), mod_members (super modo, cases à lui seul, alertes
//     coupées), mod_member_categories (catégories de chaque modo)
//   amis, partages : friendships, shared_lists, shared_list_members, shared_cards, shared_invites, template_marks,
//     template_sends
//   dictionnaire commun : dict_senses, dict_values, dict_versions, dict_proposals, dict_images (acceptées), dict_usage
//   faux doublons (étape 63) : dict_conflicts (cas), dict_distinct (paires « distinctes » décidées par l'admin),
//     dict_conflict_cards (cartes des comptes tombées sur un cas), dict_conflict_proposals (propositions + commentaires),
//     dict_conflict_ai (étape 66 : avis de Claude, pourcentage et raison)
//   signalements de cartes (étape 84) : card_reports (motif fixe, carte, origine, état ; copie courte de la carte pour
//     une carte personnelle seulement)
//   annonces, version : announcements, announcement_reads, app_release
//   notifications : modèles, ciblages, règles, programmations, invitations (jamais les abonnements ni leurs clés)
//   duels, ligue : duels, league_weeks
//   équipes (étape 54) : teams, team_members, team_invites, team_goals, team_weeks (classements figés), team_rewards
//   idées et récompenses (étape 52) : ideas, idea_rewards
//   messages (étape 53) : cheer_messages (liste des messages prédéfinis), cheers (encouragements, 30 jours au plus),
//     admin_threads, admin_messages (conversations avec l'équipe, un an au plus)
//   file d'attente : claude_requests et claude_proposals (résumés seulement : sans payload ni résultats)
//   journaux, 90 derniers jours seulement : activity_log, activity_daily, activity_game_counted, client_errors,
//     client_error_events, notification_campaigns, notification_auto_log
//   images : liste des chemins du bucket card-images (jamais les fichiers)
// Jamais : schéma auth (mots de passe), clés VAPID, secrets, abonnements push (push_subscriptions, push_config,
//   push_events), envois détaillés (notification_deliveries), fichiers images, événements des amis (friend_feed :
//   recalculés, 14 jours), file des mots à examiner du dictionnaire (dict_conflict_todo, étape 63 : temporaire, refaite
//   par l'analyse), dernière alerte envoyée à chaque modo (mod_alert_state, étape 66 : dérivée). Par précaution, toute
//   colonne dont le nom évoque un secret (password, secret, token, private, vapid, p256dh, endpoint, auth) est retirée du fichier.
//
// Fichier : vocab-AAAA-MM-JJ-HHMM.json.gz (heure UTC). Contenu : { header, tables, images, footer }
//   header : date, type, version de l'appli (app_release), DATA_VERSION, nombre de lignes PAR TABLE (au début de la lecture)
//   footer : nombre de lignes réellement lues par table (une différence vient d'une modification pendant la lecture)
// Rotation : les 8 sauvegardes réussies les plus récentes sont gardées ; les autres sont supprimées (fichier et liste).
// Notification à l'admin : action admin_alert de send-push (version 42 ou plus) : « Sauvegarde faite : X Mo, N comptes,
//   M cartes » ou « Sauvegarde échouée : raison » (même chemin que les alertes d'erreur de l'étape 41 : sans catégorie ni
//   heures calmes). Si cette notification échoue, la sauvegarde reste valable.
//
// Secrets (Supabase → Edge Functions → Secrets) : PUSH_CRON_SECRET (le même que send-push). SUPABASE_URL et
// SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.
//
// Déploiement : supabase functions deploy backup --no-verify-jwt
//   (--no-verify-jwt : le contrôle du jeton admin ou du secret est fait ici ; l'appel de pg_cron n'a pas de jeton.)
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

// === CONFIG ===
const VERSION = "99";
const BUCKET = "backups";
const KEEP = 8;                                  // sauvegardes réussies gardées
const LOG_DAYS = 90;                             // journaux : 90 jours
const MAX_ERR = 300;                             // longueur d'un message d'erreur gardé

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// Client Supabase (clé de service). Créé à la demande ; remplaçable pour les tests.
// deno-lint-ignore no-explicit-any
type Sb = any;
let sbClient: Sb | null = null;
export function setClient(c: Sb) { sbClient = c; }
function sb(): Sb {
  if (!sbClient) {
    sbClient = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return sbClient;
}
function pushSecret(): string { return (Deno.env.get("PUSH_CRON_SECRET") ?? "").trim(); }
function errText(e: unknown): string {
  const o = e as { message?: string; hint?: string } | null;
  return String(o?.message ?? e).replace(/\s+/g, " ").slice(0, MAX_ERR);
}

// === TABLES SAUVEGARDÉES ===
// name ; order = colonnes de tri (clé primaire : lecture par paquets stable) ; size = lignes par paquet (petit pour
// les tables à grosses lignes) ; cols = colonnes lues (« * » par défaut) ; since = [colonne] : seulement les 90 derniers
// jours ; eq = [colonne, valeur] : filtre.
type T = { name: string; order: string[]; size?: number; cols?: string; since?: string; eq?: [string, string] };
export const TABLES: T[] = [
  { name: "user_data", order: ["user_id", "key"], size: 20 },
  { name: "profiles", order: ["user_id"] },
  { name: "admins", order: ["user_id"] },
  // Modérateurs et rôles (étape 66) : petites tables, aucune donnée secrète. À la restauration : mod_categories, puis
  // mod_members, puis mod_member_categories (qui citent les deux) : claude/restore-backup.py s'en charge.
  { name: "mod_categories", order: ["id"] },
  { name: "mod_members", order: ["user_id"] },
  { name: "mod_member_categories", order: ["user_id", "category_id"] },
  { name: "devices", order: ["device_id"] },
  { name: "user_public_stats", order: ["user_id"] },
  { name: "user_status", order: ["user_id", "day"] },
  { name: "notification_prefs", order: ["user_id"] },
  { name: "friendships", order: ["id"] },
  { name: "shared_lists", order: ["id"] },
  { name: "shared_list_members", order: ["list_id", "user_id"], size: 200 },
  { name: "shared_cards", order: ["list_id", "card_id"], size: 200 },
  { name: "shared_invites", order: ["id"], size: 100 },
  { name: "template_marks", order: ["owner", "kind", "item_id"] },
  { name: "template_sends", order: ["id"], size: 100 },
  { name: "dict_senses", order: ["id"], size: 1000 },
  { name: "dict_values", order: ["sense_id", "lang"], size: 1000 },
  { name: "dict_versions", order: ["id"], size: 500 },
  { name: "dict_proposals", order: ["id"] },
  { name: "dict_images", order: ["id"], eq: ["status", "accepted"] },
  { name: "dict_usage", order: ["user_id", "day"], since: "day" },
  // Faux doublons (étape 63) : toutes les lignes (petites tables, aucune donnée secrète). À la restauration,
  // dict_conflicts est insérée avant dict_conflict_cards et dict_conflict_proposals : claude/restore-backup.py s'en charge.
  { name: "dict_conflicts", order: ["id"], size: 500 },
  { name: "dict_distinct", order: ["a", "b"], size: 1000 },
  { name: "dict_conflict_cards", order: ["user_id", "card_id"], size: 500 },
  { name: "dict_conflict_proposals", order: ["id"], size: 500 },
  // Avis de Claude sur les faux doublons (étape 66) : pourcentage, raison courte, action conseillée.
  { name: "dict_conflict_ai", order: ["conflict_id"], size: 500 },
  // Signalements de cartes (étape 84) : toutes les lignes (motif fixe, état ; aucune donnée secrète). À la restauration,
  // après shared_lists et dict_senses, qu'elle cite : claude/restore-backup.py s'en charge.
  { name: "card_reports", order: ["id"], size: 500 },
  { name: "announcements", order: ["id"] },
  { name: "announcement_reads", order: ["announcement_id", "user_id"] },
  { name: "app_release", order: ["version"] },
  { name: "notification_templates", order: ["id"] },
  { name: "notification_segments", order: ["id"] },
  { name: "notification_rules", order: ["key"] },
  { name: "notification_schedules", order: ["id"] },
  { name: "notif_invites", order: ["id"] },
  { name: "notif_invite_targets", order: ["invite_id", "user_id"] },
  { name: "notif_invite_devices", order: ["invite_id", "user_id", "device_id"] },
  { name: "duels", order: ["id"], size: 100 },
  { name: "league_weeks", order: ["user_id", "week_start"] },
  // Équipes (étape 54) : petites tables, aucune donnée secrète. À la restauration, teams est insérée avant shared_lists
  // (colonne shared_lists.team_id) : claude/restore-backup.py s'en charge.
  { name: "teams", order: ["id"] },
  { name: "team_members", order: ["team_id", "user_id"] },
  { name: "team_invites", order: ["id"] },
  { name: "team_goals", order: ["team_id", "week_start"] },
  { name: "team_weeks", order: ["team_id", "week_start"] },
  { name: "team_rewards", order: ["user_id", "week_start"] },
  // Idées et récompenses (étape 52) : toutes les lignes (petites tables, aucune donnée secrète).
  { name: "ideas", order: ["id"] },
  { name: "idea_rewards", order: ["idea_id"] },
  // Messages (étape 53) : liste des messages prédéfinis, encouragements (gardés 30 jours par la base), conversations avec
  // l'équipe (gardées un an par la base). Ordre : cheer_messages avant cheers, admin_threads avant admin_messages.
  { name: "cheer_messages", order: ["id"] },
  { name: "cheers", order: ["id"], size: 500 },
  { name: "admin_threads", order: ["user_id"] },
  { name: "admin_messages", order: ["id"], size: 500 },
  // File d'attente : résumés seulement (ni payload, ni résultats).
  { name: "claude_requests", order: ["id"],
    cols: "id,user_id,kind,status,label,card_count,batch_count,attempts,error,result_count,created_at,updated_at,started_at,finished_at,fetched_at,proposals_received,proposals_accepted,proposals_rejected,hidden_by_user,content_cleared_at" },
  { name: "claude_proposals", order: ["id"], cols: "id,request_id,user_id,batch,created_at,fetched_at" },
  // Journaux : 90 derniers jours.
  { name: "activity_log", order: ["created_at", "id"], size: 500, since: "created_at" },
  { name: "activity_daily", order: ["user_id", "day"], since: "day" },
  { name: "activity_game_counted", order: ["log_id"], since: "counted_at" },
  { name: "client_errors", order: ["fingerprint"], since: "last_seen" },
  { name: "client_error_events", order: ["id"], size: 500, since: "at" },
  { name: "notification_campaigns", order: ["id"], size: 100, since: "created_at" },
  { name: "notification_auto_log", order: ["id"], size: 500, since: "created_at" },
];
// Tables qui ne sont JAMAIS lues (liste de contrôle des tests et en-tête du fichier).
// friend_feed (étape 53) : événements des amis recalculés depuis user_public_stats, gardés 14 jours, rien à restaurer.
// dict_conflict_todo (étape 63) : file temporaire des mots à examiner, refaite par l'analyse, rien à restaurer.
// mod_alert_state (étape 66) : heure de la dernière alerte envoyée à chaque modo, dérivée, rien à restaurer.
export const NEVER = ["push_subscriptions", "push_config", "push_events", "notification_deliveries", "client_error_quota", "friend_feed", "dict_conflict_todo", "mod_alert_state"];
// Colonnes retirées du fichier si leur nom évoque un secret (précaution si une colonne est ajoutée plus tard).
const SECRET_COL = /password|passwd|secret|token|private|vapid|p256dh|endpoint|^auth$|pin_hash|api_?key/i;

// === ACCÈS ===
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
type Caller = { kind: "admin"; userId: string } | { kind: "secret" };
// Admin non bloqué, ou (étape 66) modérateur avec la case « backups.act » (mod_perms_svc : cases réelles du compte,
// vides si le compte est bloqué ou si le rôle a été retiré). Script de l'étape 66 absent : admin seulement, comme avant.
async function getCaller(req: Request): Promise<Caller | null> {
  const secret = req.headers.get("x-push-secret") ?? "";
  if (pushSecret() && sameSecret(secret, pushSecret())) return { kind: "secret" };
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return null;
  const { data, error } = await sb().auth.getUser(jwt);
  if (error || !data?.user) return null;
  const uid = data.user.id;
  const [{ data: adm }, { data: prof }] = await Promise.all([
    sb().from("admins").select("user_id").eq("user_id", uid).maybeSingle(),
    sb().from("profiles").select("blocked").eq("user_id", uid).maybeSingle(),
  ]);
  if (prof && (prof as { blocked?: boolean }).blocked === true) return null;
  if (adm) return { kind: "admin", userId: uid };
  const { data: perms, error: pErr } = await sb().rpc("mod_perms_svc", { p_user: uid });
  if (!pErr && Array.isArray(perms) && perms.includes("backups.act")) return { kind: "admin", userId: uid };
  return null;
}

// === LECTURE PAR PAQUETS ===
function applyFilters(q: Sb, t: T, sinceIso: string): Sb {
  if (t.since) q = q.gte(t.since, sinceIso);
  if (t.eq) q = q.eq(t.eq[0], t.eq[1]);
  return q;
}
async function countRows(t: T, sinceIso: string): Promise<number> {
  const { count, error } = await applyFilters(sb().from(t.name).select("*", { count: "exact", head: true }), t, sinceIso);
  if (error) throw new Error(`${t.name} (comptage) : ${errText(error)}`);
  return Number(count ?? 0);
}
function cleanRow(r: Record<string, unknown>): Record<string, unknown> {
  for (const k of Object.keys(r)) if (SECRET_COL.test(k)) delete r[k];
  return r;
}
// Lit une table page par page ; appelle onRows pour chaque page (écrite tout de suite dans le flux compressé).
async function readTable(t: T, sinceIso: string, onRows: (rows: Record<string, unknown>[]) => Promise<void>): Promise<number> {
  const size = t.size ?? 500;
  let from = 0, total = 0;
  for (;;) {
    let q = applyFilters(sb().from(t.name).select(t.cols ?? "*"), t, sinceIso);
    for (const c of t.order) q = q.order(c, { ascending: true });
    const { data, error } = await q.range(from, from + size - 1);
    if (error) throw new Error(`${t.name} : ${errText(error)}`);
    const rows = (Array.isArray(data) ? data : []).map((r: Record<string, unknown>) => cleanRow(r));
    if (rows.length) { await onRows(rows); total += rows.length; }
    if (rows.length < size) break;
    from += size;
  }
  return total;
}

// === FICHIER GZIP CONSTRUIT AU FUR ET À MESURE ===
// Le JSON est écrit morceau par morceau dans un flux de compression ; seule la sortie compressée est gardée en mémoire.
class GzipSink {
  raw = 0;
  private enc = new TextEncoder();
  private writer: WritableStreamDefaultWriter<Uint8Array>;
  private done: Promise<Uint8Array>;
  constructor() {
    const cs = new CompressionStream("gzip");
    this.writer = cs.writable.getWriter() as WritableStreamDefaultWriter<Uint8Array>;
    const reader = cs.readable.getReader();
    this.done = (async () => {
      const parts: Uint8Array[] = [];
      let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value); n += value.length;
      }
      const out = new Uint8Array(n);
      let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return out;
    })();
  }
  async write(s: string) {
    const b = this.enc.encode(s);
    this.raw += b.length;
    await this.writer.write(b);
  }
  async finish(): Promise<Uint8Array> {
    await this.writer.close();
    return await this.done;
  }
  abort() { try { this.writer.abort(); } catch { /* rien */ } }
}

function pad(n: number): string { return String(n).padStart(2, "0"); }
export function fileName(d: Date): string {
  return `vocab-${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}.json.gz`;
}

type Built = {
  bytes: Uint8Array; raw: number; accounts: number; cards: number; rows: Record<string, number>;
  appVersion: string | null; dataVersion: number | null;
};
// Construit le fichier : nombres de lignes (en-tête), puis chaque table par paquets, images, pied.
async function build(kind: string, startedAt: Date): Promise<Built> {
  const sinceIso = new Date(startedAt.getTime() - LOG_DAYS * 86400000).toISOString();

  // Version de l'appli et DATA_VERSION (table app_release : la plus récente).
  const { data: rel, error: relErr } = await sb().from("app_release").select("version,data_version")
    .order("version", { ascending: false }).limit(1);
  if (relErr) throw new Error("app_release : " + errText(relErr));
  const appVersion = rel?.[0]?.version != null ? String(rel[0].version) : null;
  const dataVersion = rel?.[0]?.data_version != null ? Number(rel[0].data_version) : null;

  const expected: Record<string, number> = {};
  for (const t of TABLES) expected[t.name] = await countRows(t, sinceIso);

  const sink = new GzipSink();
  try {
    const header = {
      app: "vocab", format: 1, created_at: startedAt.toISOString(), kind, function_version: VERSION,
      app_version: appVersion, data_version: dataVersion, journals_days: LOG_DAYS, rows: expected,
      excluded: { tables: NEVER, note: "schéma auth, secrets, clés VAPID, abonnements push, fichiers images (chemins seulement), journaux de plus de 90 jours, événements des amis (friend_feed), file des mots à examiner du dictionnaire (dict_conflict_todo), dernière alerte des modérateurs (mod_alert_state)" },
    };
    await sink.write('{"header":' + JSON.stringify(header) + ',"tables":{');
    const read: Record<string, number> = {};
    let cards = 0, first = true;
    for (const t of TABLES) {
      await sink.write((first ? "" : ",") + JSON.stringify(t.name) + ":[");
      first = false;
      let firstRow = true;
      read[t.name] = await readTable(t, sinceIso, async (rows) => {
        if (t.name === "user_data") {
          for (const r of rows) {
            if (typeof r.key === "string" && r.key.startsWith("cards:")) {
              const d = r.data as { cards?: unknown[] } | unknown[] | null;
              cards += Array.isArray(d) ? d.length : Array.isArray((d as { cards?: unknown[] })?.cards) ? (d as { cards: unknown[] }).cards.length : 0;
            }
          }
        }
        await sink.write((firstRow ? "" : ",") + rows.map((r) => JSON.stringify(r)).join(","));
        firstRow = false;
      });
      await sink.write("]");
    }
    await sink.write("}");

    // Images : chemins seulement.
    const { data: imgs, error: imgErr } = await sb().rpc("backup_svc_images");
    if (imgErr) throw new Error("images : " + errText(imgErr));
    await sink.write(',"images":' + JSON.stringify(Array.isArray(imgs) ? imgs : []));
    await sink.write(',"footer":' + JSON.stringify({ rows_read: read, finished_at: new Date().toISOString() }) + "}");

    const raw = sink.raw;
    const bytes = await sink.finish();
    return { bytes, raw, accounts: read["profiles"] ?? 0, cards, rows: read, appVersion, dataVersion };
  } catch (e) {
    sink.abort();
    throw e;
  }
}

// === NOTIFICATION À L'ADMIN (send-push, action admin_alert) ===
async function notifyAdmins(alert: Record<string, unknown>): Promise<string | null> {
  try {
    const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
    const res = await fetch(`${base}/functions/v1/send-push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-push-secret": pushSecret() },
      body: JSON.stringify({ action: "admin_alert", alert }),
    });
    if (!res.ok) return `send-push ${res.status}`;
    try { await res.body?.cancel(); } catch { /* rien */ }
    return null;
  } catch (e) {
    return errText(e);
  }
}
export const hooks = { notify: notifyAdmins };

// === UN PASSAGE ===
async function run(kind: "scheduled" | "manual", userId: string | null): Promise<Response> {
  const t0 = Date.now();
  const startedAt = new Date();
  // Ouverture : refus si une sauvegarde tourne déjà ou, en manuel, si la dernière date de moins d'1 heure.
  const { data: id, error: bErr } = await sb().rpc("backup_svc_begin", { p_kind: kind, p_user: userId });
  if (bErr) {
    const hint = String((bErr as { hint?: string }).hint ?? "");
    if (hint.startsWith("bk_rate")) return json({ error: "bk_rate", wait_minutes: Number(hint.split(":")[1] ?? 0) || 60 }, 429);
    if (hint === "bk_busy") return json({ error: "bk_busy" }, 409);
    const missing = ["PGRST202", "42883", "PGRST205", "42P01"].includes(String((bErr as { code?: string }).code ?? ""));
    return json({ error: missing ? "sql_missing" : "begin_failed", message: errText(bErr) }, missing ? 500 : 500);
  }
  const name = fileName(startedAt);
  let uploaded = false;
  try {
    const b = await build(kind, startedAt);
    const { error: upErr } = await sb().storage.from(BUCKET).upload(name, b.bytes, { contentType: "application/gzip", upsert: true });
    if (upErr) throw new Error("envoi du fichier : " + errText(upErr));
    uploaded = true;
    const ms = Date.now() - t0;
    const { data: fin, error: finErr } = await sb().rpc("backup_svc_finish", {
      p_id: id, p_status: "ok", p_file: name, p_size: b.bytes.length, p_raw: b.raw, p_accounts: b.accounts, p_cards: b.cards,
      p_rows: b.rows, p_ms: ms, p_message: null, p_app_version: b.appVersion, p_data_version: b.dataVersion,
    });
    if (finErr) throw new Error("clôture : " + errText(finErr));
    // Rotation : fichiers des sauvegardes trop anciennes, puis fichiers sans ligne (suppression ratée une autre fois).
    const purge: string[] = Array.isArray(fin?.purge) ? fin.purge : [];
    try {
      const { data: orph } = await sb().rpc("backup_svc_orphans");
      for (const o of Array.isArray(orph) ? orph : []) if (!purge.includes(o)) purge.push(o);
      const keep = purge.filter((p) => p !== name);
      if (keep.length) await sb().storage.from(BUCKET).remove(keep);
    } catch (e) { console.error("backup rotation", errText(e)); }

    const mb = Math.round((b.bytes.length / 1048576) * 10) / 10;
    const notifErr = await hooks.notify({ kind: "backup", ok: true, mb, accounts: b.accounts, cards: b.cards });
    if (notifErr) console.error("backup notification", notifErr);
    return json({ ok: true, notified: !notifErr, backup: {
      id, file_name: name, size_bytes: b.bytes.length, raw_bytes: b.raw, accounts: b.accounts, cards: b.cards,
      tables: Object.keys(b.rows).length, rows: b.rows, ms,
    } });
  } catch (e) {
    const msg = errText(e);
    console.error("backup", msg);
    if (uploaded) { try { await sb().storage.from(BUCKET).remove([name]); } catch { /* rien */ } }
    try {
      await sb().rpc("backup_svc_finish", { p_id: id, p_status: "error", p_ms: Date.now() - t0, p_message: msg });
    } catch (e2) { console.error("backup finish", errText(e2)); }
    await hooks.notify({ kind: "backup", ok: false, reason: msg.slice(0, 160) });
    return json({ error: "backup_failed", message: msg }, 500);
  }
}

// === EXTRAIRE UN COMPTE (étape 99, dashboard) ===
// Le fichier .json.gz est lu dans le bucket « backups », décompressé, puis : liste des comptes (profiles), ou les lignes
// user_data du compte assemblées par la fonction SQL backup_svc_assemble (même format que admin_account_export).
const FILE_RE = /^vocab-\d{4}-\d{2}-\d{2}-\d{4}\.json\.gz$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function extract(userId: string, file: string, target: string | null): Promise<Response> {
  if (!FILE_RE.test(file)) return json({ error: "bk_bad_file" }, 400);
  if (target !== null && !UUID_RE.test(target)) return json({ error: "bk_bad_user" }, 400);
  const { data: blob, error: dErr } = await sb().storage.from(BUCKET).download(file);
  if (dErr || !blob) return json({ error: "bk_not_found" }, 404);
  const text = await new Response((blob as Blob).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  // deno-lint-ignore no-explicit-any
  const dump = JSON.parse(text) as any;
  const tables = (dump && dump.tables) || {};
  const profiles: Record<string, unknown>[] = Array.isArray(tables.profiles) ? tables.profiles : [];
  const rows: Record<string, unknown>[] = Array.isArray(tables.user_data) ? tables.user_data : [];
  if (target === null) {
    const n = new Map<string, number>();
    for (const r of rows) n.set(String(r.user_id), (n.get(String(r.user_id)) ?? 0) + 1);
    const accounts = profiles.map(p => ({ user_id: String(p.user_id), identifiant: String(p.identifiant ?? "?"), pieces: n.get(String(p.user_id)) ?? 0 }))
      .sort((a, b) => a.identifiant.localeCompare(b.identifiant));
    return json({ accounts });
  }
  const prof = profiles.find(p => String(p.user_id) === target);
  const mine = rows.filter(r => String(r.user_id) === target).map(r => ({ key: r.key, data: r.data }));
  if (!prof || !mine.length) return json({ error: "bk_no_account" }, 404);
  const { data, error } = await sb().rpc("backup_svc_assemble", { p_rows: mine });
  if (error) return json({ error: "server", message: errText(error) }, 500);
  if (!data) return json({ error: "bk_no_account" }, 404);
  await sb().from("activity_log").insert({ user_id: userId, kind: "admin_backup",
    data: { action: "extract", target: String(prof.identifiant ?? "?"), file, via: "dashboard" } });
  return json(data);
}

// === POINT D'ENTRÉE ===
export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method === "GET") return json({ ok: true, function: "backup", version: VERSION });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    let input: Record<string, unknown> = {};
    try { input = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
    const caller = await getCaller(req);
    if (!caller) return json({ error: "forbidden" }, 403);
    const action = String(input.action ?? "run");
    if (action === "extract") {
      if (caller.kind !== "admin") return json({ error: "forbidden" }, 403);
      return await extract(caller.userId, String(input.file ?? ""), input.user_id ? String(input.user_id) : null);
    }
    if (action !== "run") return json({ error: "unknown_action" }, 400);
    // Planificateur (secret) : sauvegarde « scheduled » ; admin ou modo (jeton) : toujours « manual » (limite d'1 par heure).
    if (caller.kind === "secret") return await run("scheduled", null);
    return await run("manual", caller.userId);
  } catch (e) {
    const msg = errText(e);
    console.error("backup", msg);
    try {                                                     // étape 101 : journal du dashboard (1 par heure au plus)
      await sb().rpc("journal_svc_add", { p_level: "error", p_action: "erreur_fonction", p_message: "backup : " + msg.slice(0, 300),
        p_details: { fonction: "backup" }, p_once: "fonction:backup" });
    } catch { /* jamais bloquant */ }
    return json({ error: "server", message: msg }, 500);
  }
}

// Les tests importent ce fichier avec BACKUP_TEST=1 (pas de serveur).
if (!Deno.env.get("BACKUP_TEST")) Deno.serve(handle);
