// =====================================================================
// Supabase Edge Function « send-push » — appli de vocabulaire, version 46
// (Version 46, étape 108 : les réglages « recevoir ou non » sont dans le dashboard nuagepean (juleseg/dashboard,
//  contrats/notifications.md). Avant chaque notification, on demande au dashboard ; on envoie seulement s'il répond
//  « appli: true ». Il envoie lui-même l'e-mail. Dashboard en panne, clé absente ou sql/etape108.sql pas installé :
//  envoi comme avant. Ordre : catégorie déjà coupée dans Vocab, règle du jour, limite du jour, heures calmes, PUIS dashboard
//  (au moment du vrai départ, donc à la fin des heures calmes). Un appel = une notification comptée : jamais deux appels
//  pour la même. Pas de question pour un test ni pour les messages techniques à l'admin. Raisons ajoutées dans l'historique :
//  nuage_mail = partie seulement par e-mail ; nuage_off = coupée dans le dashboard, ou au-delà du maximum par jour.)
// (Version 45, étape 100 : l'administration a quitté l'appli pour le dashboard nuagepean. Les alertes à l'admin (erreurs,
//  sauvegarde, message reçu) ouvrent https://dashboard.nuagepean.fr/vocab-admin.html#erreurs / #sauvegardes /
//  #messages/<uuid du compte> (ADMIN_URL). Les alertes aux modérateurs (mod_alerts_svc) ne sont plus envoyées : plus
//  d'écran à ouvrir dans l'appli. Les fonctions SQL mod_* restent en base.)
// Envoi des notifications push (Web Push standard, clés VAPID), sans bibliothèque externe pour le chiffrement.
// (Version 44, étape 66 : modérateurs. Un modo avec la case « notif.send » peut envoyer et se tester (actions send et
//  test) ; avec « notif.see » ou « notif.send », il peut lancer l'action deferred. Les cases sont relues en base à
//  chaque appel (fonction SQL mod_perms_svc : vides si le compte est bloqué ou si le rôle a été retiré). L'action tick
//  envoie aussi les alertes aux modos (fonction SQL mod_alerts_svc). Rien d'autre ne change.)
//
// Appels (POST, JSON) :
//   { action: "send", campaign: {...} }   envoi immédiat ciblé            → admin ou modo « notif.send » (jeton), ou secret partagé
//   { action: "test", campaign: {...} }   « M'envoyer un test »           → admin ou modo « notif.send » (jeton) seulement
//   { action: "deferred" }                envoie les notifications reportées dont l'heure est venue
//                                                                          → admin, modo « notif.see » ou « notif.send »
//                                                                            (jeton), ou secret partagé
//   { action: "tick" }                    passage du planificateur (étape 34) : reportées, envois programmés,
//                                         règles automatiques, (étape 41) alerte d'erreur à l'admin
//                                                                          → secret partagé (pg_cron) ou admin
//   { action: "admin_alert", alert }      message technique à l'admin :
//                                         (étape 50, fonction « backup ») alert = { kind: "backup", ok: true, mb, accounts, cards }
//                                              ou { kind: "backup", ok: false, reason }
//                                         (étape 53, déclencheur msg_alert de la base, à chaque message écrit à l'équipe)
//                                              alert = { kind: "message", from, text, unread }
//                                                                          → secret partagé seulement
//   { action: "sujets" }                  déclare les sujets de Vocab au dashboard (installation) → secret partagé seulement
//   GET ?click=<id> ou { action: "click", id }   notification touchée (appelé par sw.js ; id = identifiant
//                                                aléatoire de l'envoi, connu seulement de l'appareil qui l'a reçu)
//   GET (sans paramètre)                  { ok, function, version, dashboard } (dashboard : la clé est présente)
//
// campaign = {
//   template_id?: uuid            modèle (ses textes sont relus en base), sinon :
//   category: "reminders" | "streak" | "friends" | "announcements",
//   title: { ko?, fr?, en? }, body: { ko?, fr?, en? }, screen: "home" | "review" | "lists" | "pending" | "stats" | "friends",
//   image?: "https://…",
//   segment_id?: uuid, segment_name?: string, filter: { … }   (voir supabase-etape32.sql, notification_segments)
// }
// Réponse d'un envoi : { campaign_id, targeted, sent, failed, expired, skipped, deferred,
//   reasons: { http_403: 1, expired: 1, category_off: 2, no_subscription: 1, quiet_hours: 1, daily_limit: 1, … } }
//   (reasons : nombre d'appareils ou de comptes par raison, pour afficher la vraie raison d'un échec).
//
// Limites (étape 34), pour les envois programmés et automatiques :
//   - 2 notifications par compte et par jour au maximum (jour local du compte), hors catégorie Amis
//     → raison daily_limit ; les envois immédiats et les tests comptent mais ne sont jamais bloqués ;
//   - jamais deux fois la même règle le même jour pour un compte → raison rule_today.
//   Catégories coupées, heures calmes (report) et comptes bloqués : mêmes règles que les envois immédiats.
//
// Alerte d'erreur (étape 41, dans l'action tick) : la fonction SQL client_errors_svc_alerts (script
// supabase-etape41.sql) donne les erreurs de l'appli à signaler (nouvelle erreur, ou plus de 10 occurrences en 1 h ;
// une alerte par erreur et par heure au maximum). Une seule notification par passage, envoyée à chaque appareil
// abonné des comptes admin, dans la langue de l'admin ; elle ouvre le dashboard → Erreurs (étape 100). C'est un message
// technique pour l'admin : ni catégorie, ni heures calmes, ni limite du jour, et pas de ligne dans l'historique des
// notifications. Script de l'étape 41 absent : rien n'est fait, sans erreur.
//
// Alerte de sauvegarde (étape 50, action admin_alert) : même chemin que l'alerte d'erreur (aide commune
// sendToAdmins) : « Sauvegarde faite : X Mo, N comptes, M cartes » ou « Sauvegarde échouée : raison » ; elle ouvre
// le dashboard → Sauvegardes (étape 100). Appelée par la fonction « backup » avec le secret partagé.
//
// Alerte « message reçu » (étape 53, action admin_alert, kind "message") : même chemin ; « 💬 Vocab : message de
// <identifiant> » + début du texte (140 caractères) et nombre de messages non lus ; elle ouvre le dashboard → Messages (conversation du compte, étape 100).
// Appelée par la base (déclencheur msg_alert sur admin_messages, fonction msg_alert_call : pg_net + secret lu dans
// Vault) à chaque message écrit par un compte à l'équipe.
//
// Alertes aux modérateurs (étape 66) : coupées à l'étape 100 (version 45), mod_alerts_svc n'est plus appelée.
//
// Contrôle d'accès :
//   - en-tête Authorization: Bearer <jeton de session> d'un compte non bloqué présent dans la table admins, ou (étape 66)
//     d'un modérateur dont les cases permettent l'action (voir plus haut) ;
//   - ou en-tête x-push-secret = secret PUSH_CRON_SECRET (planificateur pg_cron, secret lu dans Vault).
//   Tout autre appel (compte normal, compte bloqué, modo sans la case, sans jeton) : 403.
//
// Secrets (Supabase → Edge Functions → Secrets) :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (ex. mailto:vous@exemple.fr), PUSH_CRON_SECRET,
//   APP_URL (facultatif, par défaut https://juleseg.github.io/vocab/),
//   ADMIN_URL (facultatif, par défaut https://dashboard.nuagepean.fr/vocab-admin.html : administration, étape 100).
//   DASHBOARD_API_KEY (secrets/.env, jamais dans un log ni une réponse), DASHBOARD_URL (défaut https://dashboard.nuagepean.fr).
//   SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.
//
// Déploiement : supabase functions deploy send-push --no-verify-jwt
//   (--no-verify-jwt : le contrôle du jeton est fait ici ; le clic envoyé par sw.js et l'appel de pg_cron n'ont pas de jeton.)
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

// === CONFIG ===
const VERSION = "46";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const VAPID_PUBLIC = (Deno.env.get("VAPID_PUBLIC_KEY") ?? "").trim();
const VAPID_PRIVATE = (Deno.env.get("VAPID_PRIVATE_KEY") ?? "").trim();
const VAPID_SUBJECT = (Deno.env.get("VAPID_SUBJECT") ?? "").trim();
const PUSH_SECRET = (Deno.env.get("PUSH_CRON_SECRET") ?? "").trim();
const APP_URL = (Deno.env.get("APP_URL") ?? "https://juleseg.github.io/vocab/").trim();
const ADMIN_URL = (Deno.env.get("ADMIN_URL") ?? "https://dashboard.nuagepean.fr/vocab-admin.html").trim();   // étape 100
const DASH_KEY = (Deno.env.get("DASHBOARD_API_KEY") ?? "").trim();                                               // étape 108
const DASH_API = (Deno.env.get("DASHBOARD_URL") ?? "https://dashboard.nuagepean.fr").trim().replace(/\/+$/, "") + "/api/v1/notifications";

const CATEGORIES = ["reminders", "streak", "friends", "announcements"];
const SCREENS: Record<string, string> = {
  home: "#home", review: "#review", lists: "#lists", pending: "#a-valider", stats: "#stats", friends: "#amis",
};
const LANGS = ["ko", "fr", "en"];
const FALLBACK = ["fr", "en", "ko"];          // même ordre de repli que l'appli (annonces)
const VARS = ["identifiant", "serie", "record", "objectif", "a_reviser", "a_valider", "jours_inactif", "ami"];
const TTL_SECONDS = 24 * 3600;                 // le service push garde la notification 24 h si l'appareil est éteint
const PARALLEL = 8;                            // envois simultanés
const DAY_LIMIT = 2;                           // notifications par compte et par jour (hors Amis), étape 34
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

const sb = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

// === OUTILS ===
const enc = new TextEncoder();
function b64uDecode(s: string): Uint8Array {
  let t = s.replace(/-/g, "+").replace(/_/g, "/");
  while (t.length % 4) t += "=";
  const bin = atob(t);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64uEncode(u8: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// Octets → BufferSource / corps de requête (les versions récentes de TypeScript distinguent les types de tampons).
function bs(u: Uint8Array): BufferSource { return u as unknown as BufferSource; }
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function arr<T = Record<string, unknown>>(v: unknown): T[] { return Array.isArray(v) ? v as T[] : []; }
function errText(e: unknown): string { return String((e as { message?: string })?.message ?? e).slice(0, 300); }

// === WEB PUSH : CHIFFREMENT (RFC 8291, aes128gcm) ET VAPID (RFC 8292) ===
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", bs(ikm), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: bs(salt), info: bs(info) }, key, len * 8));
}

// Chiffre le message pour un navigateur (clés p256dh et auth données par l'abonnement).
export async function encryptPayload(p256dh: string, authSecret: string, payload: Uint8Array): Promise<Uint8Array> {
  const uaPublic = b64uDecode(p256dh);
  const auth = b64uDecode(authSecret);
  if (uaPublic.length !== 65 || auth.length < 16) throw new Error("bad_keys");
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", bs(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", bs(cek), "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: bs(nonce) }, aes,
    bs(concat(payload, new Uint8Array([2])))));                       // 0x02 = dernier (et seul) bloc
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);                  // taille de bloc
  header[20] = asPublic.length;                                     // 65
  return concat(header, asPublic, cipher);
}

let vapidKey: CryptoKey | null = null;
const vapidCache = new Map<string, { header: string; until: number }>();
async function vapidPrivateKey(): Promise<CryptoKey> {
  if (vapidKey) return vapidKey;
  const pub = b64uDecode(VAPID_PUBLIC);
  vapidKey = await crypto.subtle.importKey("jwk", {
    kty: "EC", crv: "P-256", d: VAPID_PRIVATE, x: b64uEncode(pub.slice(1, 33)), y: b64uEncode(pub.slice(33, 65)), ext: true,
  }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return vapidKey;
}
// En-tête Authorization VAPID pour le service push de l'adresse (un jeton par service, gardé 1 h).
export async function vapidHeader(endpoint: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const hit = vapidCache.get(aud);
  if (hit && hit.until > Date.now()) return hit.header;
  const now = Math.floor(Date.now() / 1000);
  const head = b64uEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64uEncode(enc.encode(JSON.stringify({ aud, exp: now + 12 * 3600, sub: VAPID_SUBJECT })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await vapidPrivateKey(),
    bs(enc.encode(head + "." + body))));                                // WebCrypto : signature r||s (64 octets), format JWT
  const header = `vapid t=${head}.${body}.${b64uEncode(sig)}, k=${VAPID_PUBLIC}`;
  vapidCache.set(aud, { header, until: Date.now() + 3600 * 1000 });
  return header;
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
// Envoie une notification à un abonnement. Renvoie le statut HTTP (0 = erreur réseau).
async function pushTo(sub: Sub, message: Record<string, unknown>): Promise<{ status: number; error?: string }> {
  try {
    const body = await encryptPayload(sub.p256dh, sub.auth, enc.encode(JSON.stringify(message)));
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidHeader(sub.endpoint),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(TTL_SECONDS),
        Urgency: "normal",
      },
      body: bs(body),
    });
    const status = res.status;
    let error: string | undefined;
    if (status >= 300) { try { error = (await res.text()).slice(0, 150); } catch { /* rien */ } }
    else { try { await res.body?.cancel(); } catch { /* rien */ } }
    return { status, error };
  } catch (e) {
    return { status: 0, error: String((e as Error)?.message ?? e).slice(0, 150) };
  }
}

// === TEXTES : LANGUE ET VARIABLES ===
type Texts = { title: Record<string, string>; body: Record<string, string> };
function cleanTexts(o: unknown, max: number): Record<string, string> {
  const out: Record<string, string> = {};
  if (o && typeof o === "object") {
    for (const l of LANGS) {
      const v = (o as Record<string, unknown>)[l];
      if (typeof v === "string" && v.trim()) out[l] = v.trim().slice(0, max);
    }
  }
  return out;
}
function hasText(t: Texts): boolean { return !!(Object.keys(t.title).length || Object.keys(t.body).length); }
// Langue de l'interface du compte, sinon français, anglais, coréen (une langue qui a un texte).
export function pickLang(t: Texts, ui: string): string | null {
  const has = (l: string) => !!((t.title[l] ?? "").trim() || (t.body[l] ?? "").trim());
  return [ui, ...FALLBACK.filter((l) => l !== ui)].find(has) ?? null;
}
export function renderVars(text: string, vars: Record<string, unknown>): string {
  return text.replace(/\{([a-z_]+)\}/g, (m, k) => (VARS.includes(k) && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

// === HEURES LOCALES ET HEURES CALMES ===
function localParts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(d)) if (x.type !== "literal") p[x.type] = Number(x.value);
  return { y: p.year, m: p.month, d: p.day, h: p.hour === 24 ? 0 : p.hour, mi: p.minute, s: p.second };
}
function tzOffsetMs(d: Date, tz: string): number {
  const p = localParts(d, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(d.getTime() / 1000) * 1000;
}
function toMin(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || "");
  return m ? Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2])) : -1;
}
function validTz(tz: string): string {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } catch { return "UTC"; }
}
// Date et heure locales (fuseau tz) → instant UTC (ms). Deux passages pour les changements d'heure.
function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, 0);
  let utc = guess - tzOffsetMs(new Date(guess), tz);
  utc = guess - tzOffsetMs(new Date(utc), tz);
  return utc;
}
function ymd(p: { y: number; m: number; d: number }): string {
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}
// Si « now » tombe pendant les heures calmes : date de fin des heures calmes (à reporter jusque-là), sinon null.
export function quietUntil(now: Date, tz0: string, start: string, end: string): Date | null {
  const tz = validTz(tz0 || "UTC");
  const s = toMin(start), e = toMin(end);
  if (s < 0 || e < 0 || s === e) return null;
  const p = localParts(now, tz), m = p.h * 60 + p.mi;
  const inside = s < e ? m >= s && m < e : m >= s || m < e;
  if (!inside) return null;
  let y = p.y, mo = p.m, d = p.d;
  if (m >= e) {                                              // fin des heures calmes : demain
    const n = new Date(Date.UTC(y, mo - 1, d + 1));
    y = n.getUTCFullYear(); mo = n.getUTCMonth() + 1; d = n.getUTCDate();
  }
  return new Date(zonedToUtc(y, mo, d, Math.floor(e / 60), e % 60, tz));
}
// Envoi programmé en heure locale : le jour occ est aujourd'hui pour ce compte, l'heure est venue, et elle n'était
// pas déjà passée quand l'envoi a été créé, modifié ou repris (activeFrom).
export function localDue(now: Date, tz0: string, occ: string, hhmm: string, activeFrom: string | null): boolean {
  const tz = validTz(tz0 || "UTC");
  const p = localParts(now, tz);
  if (ymd(p) !== occ) return false;
  const t = toMin(hhmm);
  if (t < 0 || p.h * 60 + p.mi < t) return false;
  const [y, mo, d] = occ.split("-").map(Number);
  const at = zonedToUtc(y, mo, d, Math.floor(t / 60), t % 60, tz);
  const from = activeFrom ? Date.parse(activeFrom) : NaN;
  return isNaN(from) || at >= from;
}

// === ACCÈS ===
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// Étape 66 : « mod » = modérateur non bloqué, avec ses cases (relues en base à chaque appel).
type Caller = { kind: "admin"; userId: string } | { kind: "mod"; userId: string; perms: string[] } | { kind: "secret" };
async function getCaller(req: Request): Promise<Caller | null> {
  const secret = req.headers.get("x-push-secret") ?? "";
  if (PUSH_SECRET && sameSecret(secret, PUSH_SECRET)) return { kind: "secret" };
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return null;
  const { data, error } = await sb.auth.getUser(jwt);
  if (error || !data?.user) return null;
  const uid = data.user.id;
  const [{ data: adm }, { data: prof }] = await Promise.all([
    sb.from("admins").select("user_id").eq("user_id", uid).maybeSingle(),
    sb.from("profiles").select("blocked").eq("user_id", uid).maybeSingle(),
  ]);
  if (prof && (prof as { blocked?: boolean }).blocked === true) return null;
  if (adm) return { kind: "admin", userId: uid };
  // Modérateur (étape 66) : cases réelles du compte ; script de l'étape 66 absent → refusé, comme avant.
  const { data: perms, error: pErr } = await sb.rpc("mod_perms_svc", { p_user: uid });
  if (pErr || !Array.isArray(perms) || !perms.length) return null;
  return { kind: "mod", userId: uid, perms: perms.map(String) };
}
// L'appelant a-t-il le droit de lancer cette action ? (admin et secret : comme avant ; modo : selon ses cases.)
function allowed(caller: Caller, action: string): boolean {
  if (caller.kind !== "mod") return true;
  const has = (p: string) => caller.perms.includes(p);
  if (action === "send" || action === "test") return has("notif.send");
  if (action === "deferred") return has("notif.see") || has("notif.send");
  return false;                                              // tick, admin_alert, action inconnue : jamais pour un modo
}

// Clé publique : copiée dans push_config si elle n'y est pas (ou différente), pour l'appli.
let keySynced = false;
async function syncPublicKey() {
  if (keySynced || !VAPID_PUBLIC) return;
  const { data } = await sb.from("push_config").select("vapid_public_key").eq("id", 1).maybeSingle();
  if (!data || (data as { vapid_public_key?: string }).vapid_public_key !== VAPID_PUBLIC) {
    await sb.from("push_config").upsert({ id: 1, vapid_public_key: VAPID_PUBLIC, updated_at: new Date().toISOString() });
  }
  keySynced = true;
}

// === RÉGLAGES DU DASHBOARD NUAGEPEAN (ÉTAPE 108) ===
// Un sujet par catégorie. Les id ne changent jamais ; titre et detail sont vus par tout le monde dans le dashboard.
const SUJETS: Record<string, { id: string; titre: string; detail: string }> = {
  reminders: { id: "rappels", titre: "Rappels de révision", detail: "Des cartes t'attendent, ou ton objectif du jour n'est pas encore fait." },
  streak: { id: "serie", titre: "Ma série", detail: "Ta série de jours est en danger, sauvée par un gel, ou atteint un palier." },
  friends: { id: "amis", titre: "Amis, duels et équipes", detail: "Demandes d'ami, listes reçues, duels, encouragements, ligue et équipes." },
  announcements: { id: "annonces", titre: "Annonces et réponses", detail: "Nouveautés de Vocab, messages de l'équipe, réponses à tes idées et à tes phrases." },
};
type Ask = { user_id: string; compte: string; title: string; body: string };
type Answer = { appli: boolean; mail: boolean };
let dashDown = 0;                                            // en panne : plus aucune question jusqu'à cette heure

async function dashCall(method: string, path: string, body: unknown): Promise<{ st: number; data: any }> {
  try {
    const res = await fetch(DASH_API + path, {
      method, headers: { Authorization: `Bearer ${DASH_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5_000),
    });
    return { st: res.status, data: await res.json().catch(() => null) };
  } catch { return { st: 0, data: null }; }
}
async function declareSujets(): Promise<Record<string, unknown>> {
  if (!DASH_KEY) return { ok: false, error: "key_missing" };
  const r = await dashCall("PUT", "/sujets", { sujets: Object.values(SUJETS).map((s) => ({ ...s, appli: true, mail: false })) });
  return r.st === 200 ? { ok: true, sujets: r.data?.sujets } : { ok: false, error: r.st ? `dashboard ${r.st}` : "dashboard injoignable" };
}
// Nom de chaque compte pour le dashboard (sub nuagepean ou e-mail confirmé). Vide : on envoie comme avant.
async function dashAccounts(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!DASH_KEY || !ids.length) return out;
  const { data, error } = await sb.rpc("push_svc_nuage", { p_users: ids });
  if (error) { if (!isMissing(error)) console.error("send-push push_svc_nuage", errText(error)); return out; }
  for (const x of arr<{ user_id: string; compte: string }>(data)) out.set(x.user_id, x.compte);
  return out;
}
// Une question par notification. Compte absent de la réponse rendue ici = pas de décision : envoyer comme avant.
// Même texte : jusqu'à 200 comptes par appel. Jamais de second appel, même après une erreur.
async function askDashboard(category: string, asks: Ask[], url: string): Promise<Map<string, Answer>> {
  const out = new Map<string, Answer>();
  const groups = new Map<string, Ask[]>();
  for (const a of asks) {
    const k = JSON.stringify([a.title, a.body]);
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  const lots: Ask[][] = [];
  for (const g of groups.values()) for (let i = 0; i < g.length; i += 200) lots.push(g.slice(i, i + 200));
  let why = "";
  await runAll(lots, async (lot) => {
    if (Date.now() < dashDown) return;
    const { title, body } = lot[0];
    const r = await dashCall("POST", "", {
      sujet: SUJETS[category].id, titre: title.trim() || body, texte: title.trim() ? body : "", url, comptes: lot.map((a) => a.compte),
    });
    if (r.st === 200 && Array.isArray(r.data?.resultats)) {
      const by = new Map(arr<{ compte: string; appli?: boolean; mail?: boolean }>(r.data.resultats).map((x) => [x.compte, x]));
      for (const a of lot) {
        const x = by.get(a.compte);
        if (x) out.set(a.user_id, { appli: x.appli === true, mail: x.mail === true });
      }
      return;
    }
    why = r.st ? `réponse ${r.st} ${String(r.data?.error ?? "").slice(0, 40)}`.trim() : "pas de réponse";
    if (r.st === 0 || r.st >= 500 || r.st === 401 || r.st === 403) dashDown = Date.now() + 60_000;
    else if (r.data?.error === "sujet_inconnu") await declareSujets();    // pour la prochaine fois
  });
  if (why) {
    console.warn("send-push dashboard :", why);
    try {
      await sb.rpc("journal_svc_add", { p_level: "warn", p_action: "erreur_fonction",
        p_message: `Notifications envoyées sans les réglages du dashboard : ${why}`, p_details: { fonction: "send-push" }, p_once: "notifs:dashboard" });
    } catch { /* jamais bloquant */ }
  }
  return out;
}
// Raison de ne pas envoyer la notification de l'appli (null : l'envoyer).
function refusal(a: Answer | undefined, hasDevice: boolean): string | null {
  if (a && (!a.appli || !hasDevice)) return a.mail ? "nuage_mail" : a.appli ? "no_subscription" : "nuage_off";
  return hasDevice ? null : "no_subscription";
}
const pageUrl = (screen: string) => `${APP_URL}${SCREENS[screen] ?? "#home"}`;

// === ENVOI ===
type Result = {
  id: string; status: string; reason: string | null; http_status: number | null;
  subscription_id: string | null; outcome: "ok" | "expired" | "fail" | "none";
};
async function sendOne(d: { id: string; sub: Sub; message: Record<string, unknown> }): Promise<Result> {
  const r = await pushTo(d.sub, d.message);
  if (r.status >= 200 && r.status < 300) {
    return { id: d.id, status: "sent", reason: null, http_status: r.status, subscription_id: d.sub.id, outcome: "ok" };
  }
  if (r.status === 404 || r.status === 410) {               // abonnement expiré : supprimé
    return { id: d.id, status: "failed", reason: "expired", http_status: r.status, subscription_id: d.sub.id, outcome: "expired" };
  }
  return {
    id: d.id, status: "failed", reason: r.status ? `http_${r.status}` + (r.error ? ` ${r.error}` : "") : `error ${r.error ?? ""}`.trim(),
    http_status: r.status || null, subscription_id: d.sub.id, outcome: "fail",
  };
}
async function runAll<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const worker = async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
  return out;
}
async function report(results: Result[]) {
  for (let i = 0; i < results.length; i += 200) {
    const { error } = await sb.rpc("push_svc_report", { p_results: results.slice(i, i + 200) });
    if (error) throw error;
  }
}
function messageFor(id: string, title: string, body: string, url: string, image: string | null, lang: string | null) {
  return {
    id, title, body, url, lang, image: image || undefined,
    icon: new URL("icons/icon-192.png", APP_URL).href,
    badge: new URL("icons/icon-192.png", APP_URL).href,
    click: `${SB_URL}/functions/v1/send-push?click=${id}`,
    tag: "vocab-" + id,
  };
}
// Raison courte (« http_403 Forbidden » → « http_403 »), pour les compteurs par raison.
function reasonKey(r: string | null | undefined): string { return String(r ?? "").split(" ")[0] || "error"; }

type Target = {
  user_id: string; identifiant: string; ui_lang: string; tz: string; today?: string;
  vars: Record<string, unknown>; cats: Record<string, boolean>;
  quiet: { on: boolean; start: string; end: string }; subs: (Sub & { device_id: string | null })[];
  day_count?: number; rules_today?: string[];
};
// Un envoi (campagne) : texte, catégorie, ciblage, type.
type Ctx = {
  mode: "immediate" | "scheduled" | "auto"; createdBy: string | null; test: boolean;
  templateId: string | null; templateName: string | null; category: string; texts: Texts; screen: string; image: string | null;
  segmentId: string | null; segmentName: string | null; filter: Record<string, unknown>; settings: Record<string, unknown>;
  limits: boolean; ruleKey: string | null;
};
type Entry = { u: Target; vars?: Record<string, unknown>; occ?: string; event_id?: string | null };
type Summary = {
  campaign_id: string | null; targeted: number; sent: number; failed: number; expired: number; skipped: number; deferred: number;
  reasons: Record<string, number>;
};
function emptySummary(): Summary {
  return { campaign_id: null, targeted: 0, sent: 0, failed: 0, expired: 0, skipped: 0, deferred: 0, reasons: {} };
}

// Envoie une campagne à une liste de comptes. claimSource (envois programmés en heure locale et règles) :
// chaque compte + occurrence est d'abord réservé (push_svc_claim) ; ce qui est déjà fait est retiré.
// Rien de réservé : aucune campagne créée (renvoie null).
async function deliver(ctx: Ctx, entries: Entry[], claimSource: string | null): Promise<Summary | null> {
  const campaignId = crypto.randomUUID();
  if (claimSource) {
    if (!entries.length) return null;
    const rows = entries.map((e) => ({ user_id: e.u.user_id, occ: e.occ ?? "", event_id: e.event_id ?? null }));
    const { data, error } = await sb.rpc("push_svc_claim", { p_campaign: campaignId, p_source: claimSource, p_rows: rows });
    if (error) throw error;
    const ok = new Set(arr<{ user_id: string; occ: string }>(data).map((x) => x.user_id + "|" + (x.occ ?? "")));
    entries = entries.filter((e) => ok.has(e.u.user_id + "|" + (e.occ ?? "")));
    if (!entries.length) return null;
  }
  const { error: cErr } = await sb.from("notification_campaigns").insert({
    id: campaignId, created_by: ctx.createdBy, mode: ctx.mode, is_test: ctx.test, status: "sending",
    template_id: ctx.templateId, template_name: ctx.templateName, category: ctx.category,
    title: ctx.texts.title, body: ctx.texts.body, screen: ctx.screen, image: ctx.image,
    segment_id: ctx.segmentId, segment_name: ctx.segmentName, filter: ctx.filter, settings: ctx.settings,
    targeted: entries.length,
  });
  if (cErr) throw cErr;

  const now = new Date();
  const rows: Record<string, unknown>[] = [];
  // Toutes les lignes ont les mêmes colonnes (envoi groupé : une colonne absente deviendrait null).
  const row = (userId: string, o: Record<string, unknown>) => ({
    id: crypto.randomUUID(), campaign_id: campaignId, user_id: userId, subscription_id: null, device_id: null, lang: null,
    title: null, body: null, url: null, status: "skipped", reason: null, deferred_until: null, ...o,
  });
  const toSend: { id: string; sub: Sub; message: Record<string, unknown> }[] = [];
  const seen = new Set<string>();
  const names = ctx.test ? new Map<string, string>() : await dashAccounts([...new Set(entries.map((e) => e.u.user_id))]);
  const ready: { u: Target; lang: string | null; title: string; body: string }[] = [];   // à envoyer maintenant
  for (const e of entries) {
    const u = e.u;
    if (seen.has(u.user_id)) {                                // même règle deux fois dans ce passage
      rows.push(row(u.user_id, { status: "skipped", reason: "rule_today" }));
      continue;
    }
    seen.add(u.user_id);
    if (!u.subs.length && !names.has(u.user_id)) {            // sans appareil, mais connu du dashboard : peut-être l'e-mail
      rows.push(row(u.user_id, { status: "skipped", reason: "no_subscription" }));
      continue;
    }
    if (!ctx.test && u.cats && u.cats[ctx.category] === false) {      // catégorie coupée par le compte
      rows.push(row(u.user_id, { status: "skipped", reason: "category_off" }));
      continue;
    }
    if (ctx.limits) {
      if (ctx.ruleKey && arr<string>(u.rules_today).includes(ctx.ruleKey)) {
        rows.push(row(u.user_id, { status: "skipped", reason: "rule_today" }));
        continue;
      }
      if (ctx.category !== "friends" && Number(u.day_count ?? 0) >= DAY_LIMIT) {
        rows.push(row(u.user_id, { status: "skipped", reason: "daily_limit" }));
        continue;
      }
    }
    const vars = { ...(u.vars ?? {}), ...(e.vars ?? {}) };
    const lang = pickLang(ctx.texts, u.ui_lang);
    const title = renderVars(lang ? ctx.texts.title[lang] ?? "" : "", vars);
    const body = renderVars(lang ? ctx.texts.body[lang] ?? "" : "", vars);
    const until = ctx.test || !u.quiet?.on ? null : quietUntil(now, u.tz, u.quiet.start, u.quiet.end);
    if (!until) { ready.push({ u, lang, title, body }); continue; }
    // Heures calmes : question posée au dashboard au moment du départ (processDeferred). Sans appareil : une ligne quand même.
    for (const s of u.subs.length ? u.subs : [null]) {
      const id = crypto.randomUUID();
      rows.push(row(u.user_id, {
        id, subscription_id: s?.id ?? null, device_id: s?.device_id ?? null, lang, title, body,
        url: `${APP_URL}?n=${id}${SCREENS[ctx.screen] ?? "#home"}`,
        status: "deferred", reason: "quiet_hours", deferred_until: until.toISOString(),
      }));
    }
  }
  const answers = await askDashboard(ctx.category, ready.filter((x) => names.has(x.u.user_id))
    .map((x) => ({ user_id: x.u.user_id, compte: names.get(x.u.user_id) as string, title: x.title, body: x.body })), pageUrl(ctx.screen));
  for (const { u, lang, title, body } of ready) {
    const no = refusal(answers.get(u.user_id), u.subs.length > 0);
    if (no) { rows.push(row(u.user_id, { lang, title, body, status: "skipped", reason: no })); continue; }
    for (const s of u.subs) {
      const id = crypto.randomUUID();
      const url = `${APP_URL}?n=${id}${SCREENS[ctx.screen] ?? "#home"}`;
      rows.push(row(u.user_id, { id, subscription_id: s.id, device_id: s.device_id, lang, title, body, url, status: "pending" }));
      toSend.push({ id, sub: s, message: messageFor(id, title, body, url, ctx.image, lang) });
    }
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb.from("notification_deliveries").insert(rows.slice(i, i + 500));
    if (error) throw error;
  }
  const results = await runAll(toSend, sendOne);
  await report(results);
  await sb.from("notification_campaigns").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", campaignId);

  const reasons: Record<string, number> = {};
  const add = (r: string | null | undefined) => { if (r) { const k = reasonKey(r); reasons[k] = (reasons[k] ?? 0) + 1; } };
  for (const r of rows) if (r.status === "skipped" || r.status === "deferred") add(r.reason as string | null);
  for (const r of results) if (r.status === "failed") add(r.reason);
  return {
    campaign_id: campaignId, targeted: entries.length,
    sent: results.filter((r) => r.status === "sent").length,
    failed: results.filter((r) => r.status === "failed").length,
    expired: results.filter((r) => r.outcome === "expired").length,
    skipped: rows.filter((r) => r.status === "skipped").length,
    deferred: rows.filter((r) => r.status === "deferred").length,
    reasons,
  };
}

// Texte d'un modèle (relu en base).
async function loadTemplate(id: string) {
  const { data: tp, error } = await sb.from("notification_templates").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return tp as Record<string, unknown> | null;
}

// Envoi immédiat ou test (étape 32, inchangé sauf les raisons détaillées dans la réponse ; étape 66 : un modo avec la
// case « notif.send » est traité comme l'admin, son envoi est noté sous son nom : colonne created_by).
async function sendCampaign(caller: Caller, input: Record<string, unknown>, test: boolean) {
  const c = (input.campaign ?? {}) as Record<string, unknown>;
  let texts: Texts = { title: cleanTexts(c.title, 120), body: cleanTexts(c.body, 400) };
  let category = CATEGORIES.includes(String(c.category)) ? String(c.category) : "announcements";
  let screen = SCREENS[String(c.screen)] ? String(c.screen) : "home";
  let image = typeof c.image === "string" && /^https:\/\/\S+$/.test(c.image) ? c.image.slice(0, 500) : null;
  let templateId: string | null = null, templateName: string | null = null;
  if (typeof c.template_id === "string" && UUID_RE.test(c.template_id)) {
    const t = await loadTemplate(c.template_id);
    if (!t) return json({ error: "template_not_found" }, 400);
    templateId = String(t.id); templateName = String(t.name ?? "");
    texts = { title: cleanTexts(t.title, 120), body: cleanTexts(t.body, 400) };
    category = String(t.category); screen = String(t.screen);
    image = typeof t.image === "string" && t.image ? t.image : null;
  }
  if (!hasText(texts)) return json({ error: "empty_text" }, 400);

  const userId = caller.kind === "secret" ? null : caller.userId;
  let filter = (c.filter && typeof c.filter === "object" && !Array.isArray(c.filter)) ? c.filter as Record<string, unknown> : {};
  if (test) {
    if (!userId) return json({ error: "forbidden" }, 403);
    filter = { users: [userId] };                            // test : seulement le compte qui l'a demandé
  }
  const segmentId = typeof c.segment_id === "string" && UUID_RE.test(c.segment_id) && !test ? c.segment_id : null;
  const segmentName = test ? null : (typeof c.segment_name === "string" ? c.segment_name.slice(0, 120) : null);

  const { data: tg, error: tgErr } = await sb.rpc("push_svc_targets", { p_filter: filter });
  if (tgErr) throw tgErr;
  const targets = arr<Target>(tg);
  const res = await deliver({
    mode: "immediate", createdBy: userId, test,
    templateId, templateName, category, texts, screen, image, segmentId, segmentName, filter, settings: {},
    limits: false, ruleKey: null,
  }, targets.map((u) => ({ u })), null);
  return json(res ?? emptySummary());
}

// Envois reportés dont l'heure est venue (fin des heures calmes).
async function processDeferred(): Promise<{ sent: number; failed: number; skipped: number }> {
  let { data, error } = await sb.rpc("push_svc_due_take", { p_limit: 300 });              // étape 108 : réservées à ce passage
  if (error && isMissing(error)) ({ data, error } = await sb.rpc("push_svc_due", { p_limit: 300 }));
  if (error) throw error;
  const due = arr(data);
  if (!due.length) return { sent: 0, failed: 0, skipped: 0 };
  // Une question par personne et par envoi, quel que soit son nombre d'appareils.
  const key = (d: Record<string, unknown>) => `${d.campaign_id}|${d.user_id}`;
  const open = due.filter((d) => !d.blocked && d.cat_on !== false);
  const names = await dashAccounts([...new Set(open.map((d) => String(d.user_id)))]);
  const camps = new Map<string, Map<string, Record<string, unknown>>>();
  for (const d of open) {
    const c = String(d.campaign_id), m = camps.get(c) ?? new Map();
    if (names.has(String(d.user_id)) && !m.has(String(d.user_id))) m.set(String(d.user_id), d);
    camps.set(c, m);
  }
  const answers = new Map<string, Answer>();
  for (const [c, m] of camps) {
    const first = [...m.values()][0];
    if (!first) continue;
    const a = await askDashboard(CATEGORIES.includes(String(first.category)) ? String(first.category) : "announcements",
      [...m].map(([u, d]) => ({ user_id: u, compte: names.get(u) as string, title: String(d.title ?? ""), body: String(d.body ?? "") })),
      pageUrl(String(first.screen)));
    for (const [u, x] of a) answers.set(`${c}|${u}`, x);
  }
  const results: Result[] = [];
  const toSend: { id: string; sub: Sub; message: Record<string, unknown> }[] = [];
  for (const d of due) {
    const id = String(d.id);
    if (d.blocked) results.push({ id, status: "skipped", reason: "blocked", http_status: null, subscription_id: null, outcome: "none" });
    else if (d.cat_on === false) results.push({ id, status: "skipped", reason: "category_off", http_status: null, subscription_id: null, outcome: "none" });
    else if (refusal(answers.get(key(d)), !!d.subscription_id)) {
      results.push({ id, status: "skipped", reason: refusal(answers.get(key(d)), !!d.subscription_id), http_status: null, subscription_id: null, outcome: "none" });
    }
    else if (!d.endpoint) results.push({ id, status: "failed", reason: "expired", http_status: null, subscription_id: null, outcome: "none" });
    else {
      toSend.push({
        id, sub: { id: String(d.subscription_id), endpoint: String(d.endpoint), p256dh: String(d.p256dh), auth: String(d.auth) },
        message: messageFor(id, String(d.title ?? ""), String(d.body ?? ""), String(d.url ?? APP_URL),
          typeof d.image === "string" ? d.image : null, typeof d.lang === "string" ? d.lang : null),
      });
    }
  }
  results.push(...await runAll(toSend, sendOne));
  if (results.length) await report(results);
  return {
    sent: results.filter((r) => r.status === "sent").length,
    failed: results.filter((r) => r.status === "failed").length,
    skipped: results.filter((r) => r.status === "skipped").length,
  };
}

// === PLANIFICATEUR (étape 34) ===
type TickOut = {
  version: string; at: string; ms?: number;
  deferred: { sent: number; failed: number; skipped: number } | null;
  scheduled: Record<string, unknown>[]; rules: Record<string, unknown>[]; errors: string[];
  error_alerts?: Record<string, unknown> | null;            // étape 41
};
function short(s: Summary) {
  return { campaign_id: s.campaign_id, targeted: s.targeted, sent: s.sent, failed: s.failed, skipped: s.skipped,
           deferred: s.deferred, reasons: s.reasons };
}

// Envois programmés arrivés à échéance. Ciblage recalculé maintenant.
// Fuseau de l'admin : tous les comptes ciblés d'un coup. Heure locale : seulement les comptes dont l'heure locale
// est venue (les autres partiront aux passages suivants), chaque compte une seule fois par jour d'envoi.
async function runSchedules(out: TickOut) {
  const { data, error } = await sb.rpc("push_svc_sched_due");
  if (error) throw error;
  const now = new Date();
  for (const s of arr(data)) {
    try {
      const tp = s.template as Record<string, unknown> | null;
      const texts: Texts = tp
        ? { title: cleanTexts(tp.title, 120), body: cleanTexts(tp.body, 400) }
        : { title: cleanTexts(s.title, 120), body: cleanTexts(s.body, 400) };
      const settings = { schedule_id: s.id, schedule_name: s.name, occ: s.occ, local: !!s.local };
      const filter = (s.filter && typeof s.filter === "object" && !Array.isArray(s.filter)) ? s.filter as Record<string, unknown> : {};
      if (!hasText(texts)) {                                   // modèle supprimé et pas de texte : envoi en erreur
        if (!s.local || s.final) {
          await sb.from("notification_campaigns").insert({
            mode: "scheduled", status: "error", error: "template_missing", created_by: s.created_by ?? null,
            segment_name: s.segment_name ?? null, filter, settings, targeted: 0, finished_at: new Date().toISOString(),
          });
          out.scheduled.push({ id: s.id, name: s.name, error: "template_missing" });
        }
        continue;
      }
      const { data: tg, error: tgErr } = await sb.rpc("push_svc_auto_targets", { p_filter: filter });
      if (tgErr) throw tgErr;
      let targets = arr<Target>(tg);
      if (s.local) targets = targets.filter((u) => localDue(now, u.tz, String(s.occ), String(s.send_time), s.active_from as string | null));
      if (s.local && !targets.length) continue;
      const ctx: Ctx = {
        mode: "scheduled", createdBy: (s.created_by as string) ?? null, test: false,
        templateId: tp ? String(tp.id) : null, templateName: tp ? String(tp.name ?? "") : null,
        category: CATEGORIES.includes(String(tp ? tp.category : s.category)) ? String(tp ? tp.category : s.category) : "announcements",
        texts, screen: SCREENS[String(tp ? tp.screen : s.screen)] ? String(tp ? tp.screen : s.screen) : "home",
        image: typeof (tp ? tp.image : s.image) === "string" && (tp ? tp.image : s.image) ? String(tp ? tp.image : s.image) : null,
        segmentId: (s.segment_id as string) ?? null, segmentName: (s.segment_name as string) ?? null,
        filter, settings, limits: true, ruleKey: null,
      };
      const entries = targets.map((u) => ({ u, occ: String(s.occ) }));
      // Heure locale : réservation par compte (un compte, un jour). Fuseau de l'admin : la ligne de l'envoi programmé
      // a déjà été avancée par push_svc_sched_due (pas de double envoi possible).
      const res = await deliver(ctx, entries, s.local ? "schedule:" + s.id : null);
      if (res) out.scheduled.push({ id: s.id, name: s.name, ...short(res) });
    } catch (e) {
      out.errors.push(`schedule ${String(s.name ?? s.id)}: ${errText(e)}`);
    }
  }
}

// Règles automatiques : comptes donnés par push_svc_rules_due (déjà filtrés : heure, conditions, pas déjà faits).
async function runRules(out: TickOut) {
  const { data, error } = await sb.rpc("push_svc_rules_due");
  if (error) throw error;
  for (const r of arr(data)) {
    const key = String(r.key);
    try {
      const cands = arr<{ user_id: string; occ: string; event_id?: string | null; vars?: Record<string, unknown> }>(r.candidates);
      const ids = [...new Set(cands.map((c) => c.user_id))];
      if (!ids.length) continue;
      const { data: tg, error: tgErr } = await sb.rpc("push_svc_auto_targets", { p_filter: { users: ids } });
      if (tgErr) throw tgErr;
      const byId = new Map(arr<Target>(tg).map((u) => [u.user_id, u]));
      const entries: Entry[] = cands.filter((c) => byId.has(c.user_id))
        .map((c) => ({ u: byId.get(c.user_id) as Target, occ: c.occ, event_id: c.event_id ?? null, vars: c.vars ?? {} }));
      const tp = (r.template ?? {}) as Record<string, unknown>;
      const ctx: Ctx = {
        mode: "auto", createdBy: null, test: false,
        templateId: tp.id ? String(tp.id) : null, templateName: tp.name ? String(tp.name) : null,
        category: CATEGORIES.includes(String(r.category)) ? String(r.category) : "announcements",
        texts: { title: cleanTexts(tp.title, 120), body: cleanTexts(tp.body, 400) },
        screen: SCREENS[String(tp.screen)] ? String(tp.screen) : "home",
        image: typeof tp.image === "string" && tp.image ? tp.image : null,
        segmentId: null, segmentName: null, filter: {}, settings: { rule: key }, limits: true, ruleKey: key,
      };
      if (!hasText(ctx.texts)) { out.errors.push(`rule ${key}: empty_text`); continue; }
      const res = await deliver(ctx, entries, "rule:" + key);
      if (res) out.rules.push({ key, ...short(res) });
    } catch (e) {
      out.errors.push(`rule ${key}: ${errText(e)}`);
    }
  }
}

// === MESSAGES TECHNIQUES À L'ADMIN (alertes d'erreurs, étape 41 ; sauvegardes, étape 50 ; messages reçus, étape 53) ===
// Une seule notification, envoyée à chaque appareil abonné des comptes admin, dans la langue de l'admin. Ni catégorie,
// ni heures calmes, ni limite du jour, et pas de ligne dans l'historique des notifications. Abonnement expiré : supprimé.
function isMissing(e: unknown): boolean {
  const code = String((e as { code?: string })?.code ?? ""), msg = String((e as { message?: string })?.message ?? "");
  return ["PGRST202", "42883", "PGRST205", "42P01"].includes(code) || /could not find|does not exist|schema cache/i.test(msg);
}
function fill(s: string, v: Record<string, unknown>): string { return s.replace(/\{([a-z]+)\}/g, (m, k) => (v[k] !== undefined ? String(v[k]) : m)); }

type AdminSend = { sent: number; failed: number; expired: number; no_subscription: number };
// Envoie à des appareils (messages techniques) ; abonnements expirés supprimés. Compte les résultats dans res.
async function sendTech(toSend: { id: string; sub: Sub; message: Record<string, unknown> }[], res: AdminSend) {
  const results = await runAll(toSend, sendOne);
  for (const r of results) {
    if (r.status === "sent") res.sent++;
    else {
      res.failed++;
      if (r.outcome === "expired" && r.subscription_id) {        // abonnement expiré : supprimé (comme les autres envois)
        res.expired++;
        await sb.from("push_subscriptions").delete().eq("id", r.subscription_id);
      }
    }
  }
  return results;
}
// texts(lang) → titre et texte ; section = écran du dashboard à ouvrir (ex. erreurs → ADMIN_URL#erreurs, étape 100).
async function sendToAdmins(texts: (lang: string) => { title: string; body: string }, section: string): Promise<AdminSend> {
  const res: AdminSend = { sent: 0, failed: 0, expired: 0, no_subscription: 0 };
  const { data: adm, error: aErr } = await sb.from("admins").select("user_id");
  if (aErr) throw aErr;
  const ids = arr<{ user_id: string }>(adm).map((a) => a.user_id);
  if (!ids.length) return res;
  const { data: tg, error: tgErr } = await sb.rpc("push_svc_auto_targets", { p_filter: { users: ids } });
  if (tgErr) throw tgErr;
  const toSend: { id: string; sub: Sub; message: Record<string, unknown> }[] = [];
  for (const u of arr<Target>(tg)) {
    if (!u.subs.length) { res.no_subscription++; continue; }
    const lang = LANGS.includes(u.ui_lang) ? u.ui_lang : "fr";
    const tx = texts(lang);
    for (const s of u.subs) {
      const id = crypto.randomUUID();
      toSend.push({ id, sub: s, message: messageFor(id, tx.title, tx.body, `${ADMIN_URL}#${section}`, null, lang) });
    }
  }
  await sendTech(toSend, res);
  return res;
}

// --- Alertes d'erreurs (étape 41) ---
// Erreurs de l'appli à signaler (client_errors_svc_alerts les note comme signalées : une alerte par erreur et par
// heure au maximum). Une seule notification par passage. Toucher la notification ouvre le dashboard → Erreurs.
const ERR_TEXTS: Record<string, { one: string; burst: string; many: string; body: string }> = {
  fr: { one: "⚠️ Vocab : nouvelle erreur", burst: "⚠️ Vocab : erreur répétée ({h} en 1 h)", many: "⚠️ Vocab : {n} erreurs à voir",
        body: "{msg} (v{v})" },
  en: { one: "⚠️ Vocab: new error", burst: "⚠️ Vocab: repeated error ({h} in 1 h)", many: "⚠️ Vocab: {n} errors to check",
        body: "{msg} (v{v})" },
  ko: { one: "⚠️ Vocab: 새 오류", burst: "⚠️ Vocab: 반복 오류 (1시간에 {h}번)", many: "⚠️ Vocab: 확인할 오류 {n}개",
        body: "{msg} (v{v})" },
};

async function runErrorAlerts(out: TickOut) {
  const { data, error } = await sb.rpc("client_errors_svc_alerts");
  if (error) { if (isMissing(error)) return; throw error; }   // script de l'étape 41 pas lancé : rien à faire
  const alerts = arr(data);
  if (!alerts.length) return;
  const first = alerts[0];
  const msg = String(first.message ?? "").replace(/\s+/g, " ").slice(0, 120);
  const sent = await sendToAdmins((lang) => {
    const tx = ERR_TEXTS[lang];
    const title = alerts.length > 1 ? fill(tx.many, { n: alerts.length })
      : first.reason === "burst" ? fill(tx.burst, { h: Number(first.last_hour ?? 0) }) : tx.one;
    const body = fill(tx.body, { msg, v: String(first.version ?? "?") }) + (alerts.length > 1 ? " …" : "");
    return { title, body };
  }, "erreurs");
  out.error_alerts = { alerts: alerts.length, ...sent };
}

// --- Alertes de sauvegarde (étape 50) et de message reçu (étape 53) ---
// alert = { kind: "backup", ok: true, mb, accounts, cards } ou { kind: "backup", ok: false, reason }
//      ou { kind: "message", from, text, unread }.
// Toucher la notification ouvre le dashboard → Sauvegardes (ou → Messages, conversation du compte ; étape 100).
const BK_TEXTS: Record<string, { ok: string; okBody: string; ko: string; koBody: string }> = {
  fr: { ok: "✅ Vocab : sauvegarde faite", okBody: "{mb} Mo · {accounts} comptes · {cards} cartes",
        ko: "⚠️ Vocab : sauvegarde échouée", koBody: "{reason}" },
  en: { ok: "✅ Vocab: backup done", okBody: "{mb} MB · {accounts} accounts · {cards} cards",
        ko: "⚠️ Vocab: backup failed", koBody: "{reason}" },
  ko: { ok: "✅ Vocab: 백업 완료", okBody: "{mb}MB · 계정 {accounts}개 · 카드 {cards}장",
        ko: "⚠️ Vocab: 백업 실패", koBody: "{reason}" },
};
const MSG_TEXTS: Record<string, { title: string; body: string; more: string }> = {
  fr: { title: "💬 Vocab : message de {from}", body: "{text}", more: " ({unread} non lus)" },
  en: { title: "💬 Vocab: message from {from}", body: "{text}", more: " ({unread} unread)" },
  ko: { title: "💬 Vocab: {from}님의 메시지", body: "{text}", more: " (읽지 않음 {unread}개)" },
};
async function adminAlert(alert: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (alert.kind === "message") {                            // étape 53 : message écrit à l'équipe
    const v = {
      from: String(alert.from ?? "?").replace(/\s+/g, " ").slice(0, 40),
      text: String(alert.text ?? "").replace(/\s+/g, " ").slice(0, 140),
      unread: Math.max(0, Math.floor(Number(alert.unread ?? 0)) || 0),
    };
    // Étape 100 : la notification ouvre la conversation de ce compte dans le dashboard (#messages/<uuid>) ;
    // l'alerte ne donne que l'identifiant : uuid relu dans profiles (introuvable : liste des messages).
    let who = "";
    try {
      const { data: pr } = await sb.from("profiles").select("user_id").eq("identifiant", v.from).maybeSingle();
      if (pr && UUID_RE.test(String(pr.user_id))) who = "/" + pr.user_id;
    } catch { /* liste des messages */ }
    const sent = await sendToAdmins((lang) => {
      const tx = MSG_TEXTS[lang];
      return { title: fill(tx.title, v), body: fill(tx.body, v) + (v.unread > 1 ? fill(tx.more, v) : "") };
    }, "messages" + who);
    return { ok: true, ...sent };
  }
  if (alert.kind !== "backup") return { error: "unknown_alert" };
  const ok = alert.ok === true;
  const v = {
    mb: Number(alert.mb ?? 0), accounts: Number(alert.accounts ?? 0), cards: Number(alert.cards ?? 0),
    reason: String(alert.reason ?? "?").replace(/\s+/g, " ").slice(0, 160),
  };
  const sent = await sendToAdmins((lang) => {
    const tx = BK_TEXTS[lang];
    return ok ? { title: tx.ok, body: fill(tx.okBody, v) } : { title: tx.ko, body: fill(tx.koBody, v) };
  }, "sauvegardes");
  return { ok: true, ...sent };
}

async function tick(deferred: { sent: number; failed: number; skipped: number } | null): Promise<Response> {
  const t0 = Date.now();
  const out: TickOut = { version: VERSION, at: new Date().toISOString(), deferred, scheduled: [], rules: [], errors: [] };
  try { await runSchedules(out); } catch (e) { out.errors.push("schedules: " + errText(e)); }
  try { await runRules(out); } catch (e) { out.errors.push("rules: " + errText(e)); }
  try { await runErrorAlerts(out); } catch (e) { out.errors.push("error_alerts: " + errText(e)); }   // étape 41
  out.ms = Date.now() - t0;
  try { await sb.rpc("push_svc_tick_done", { p_summary: out }); } catch { /* script de l'étape 34 absent */ }
  if (out.errors.length) console.error("send-push tick", out.errors.join(" | "));
  return json(out);
}

async function markClicked(id: string): Promise<Response> {
  if (!UUID_RE.test(id)) return new Response(null, { status: 204, headers: CORS });
  await sb.from("notification_deliveries").update({ clicked_at: new Date().toISOString() })
    .eq("id", id).is("clicked_at", null);
  return new Response(null, { status: 204, headers: CORS });
}

// === POINT D'ENTRÉE ===
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = new URL(req.url);
    if (req.method === "GET") {
      const click = url.searchParams.get("click");
      if (click) return await markClicked(click);
      return json({ ok: true, function: "send-push", version: VERSION, dashboard: !!DASH_KEY });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);
    let input: Record<string, unknown> = {};
    try { input = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
    const action = String(input.action ?? "");
    if (action === "click") return await markClicked(String(input.id ?? ""));

    const caller = await getCaller(req);
    if (!caller || !allowed(caller, action)) return json({ error: "forbidden" }, 403);
    if (!VAPID_PUBLIC || !VAPID_PRIVATE || !VAPID_SUBJECT) return json({ error: "vapid_missing" }, 500);
    if (action === "sujets") return caller.kind === "secret" ? json(await declareSujets()) : json({ error: "forbidden" }, 403);   // étape 108
    await syncPublicKey();

    // Message technique à l'admin (étapes 50 et 53) : secret partagé seulement (fonction « backup », déclencheur msg_alert).
    if (action === "admin_alert") {
      if (caller.kind !== "secret") return json({ error: "forbidden" }, 403);
      const a = (input.alert && typeof input.alert === "object") ? input.alert as Record<string, unknown> : {};
      const res = await adminAlert(a);
      return json(res, res.error ? 400 : 200);
    }

    // À chaque autre appel : d'abord les notifications reportées arrivées à échéance.
    let deferred: { sent: number; failed: number; skipped: number } | null = null;
    try { deferred = await processDeferred(); }
    catch (e) { if (action !== "tick") throw e; console.error("send-push deferred", errText(e)); }
    if (action === "deferred") return json({ deferred });
    if (action === "tick") return await tick(deferred);
    if (action === "send" || action === "test") {
      const res = await sendCampaign(caller, input, action === "test");
      if (deferred && (deferred.sent || deferred.failed || deferred.skipped)) res.headers.set("x-deferred-sent", String(deferred.sent));
      return res;
    }
    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    const msg = errText(e);
    console.error("send-push", msg);
    try {                                                     // étape 101 : journal du dashboard (1 par heure au plus)
      await sb.rpc("journal_svc_add", { p_level: "error", p_action: "erreur_fonction", p_message: "send-push : " + msg.slice(0, 300),
        p_details: { fonction: "send-push" }, p_once: "fonction:send-push" });
    } catch { /* jamais bloquant */ }
    return json({ error: "server", message: msg }, 500);
  }
});
