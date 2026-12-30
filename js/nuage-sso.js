"use strict";

// ====================================================================================================
// js/nuage-sso.js — CONNEXION UNIQUE NUAGEPEAN ET TICKETS DU DASHBOARD (ÉTAPE 98)
// Chargé juste après js/compte-email.js. Au chargement : note seulement la page courante (pour les tickets).
// Appelé par js/app.js (init : NuageSSO.takeReturn), js/compte-email.js (écran de connexion, écran « Ajoute ton e-mail »)
// et js/screens/reglages.js (carte des tickets), toujours avec typeof NuageSSO !== "undefined".
// ====================================================================================================

// === CONNEXION UNIQUE NUAGEPEAN (ÉTAPE 98) ===
// Le dashboard https://dashboard.nuagepean.fr est le fournisseur d'identité (OpenID Connect) de toutes les applis.
// GoTrue (service auth du TrueNAS) reste l'émetteur des jetons de Vocab : le dashboard y est déclaré comme fournisseur
// personnalisé « custom:nuagepean » (branche truenas, scripts/set-nuage-sso.sh). RLS, auth.uid(), is_admin(),
// has_perm(), le hors-ligne, le renouvellement et les notifications ne changent pas.
// Parcours (même onglet, jamais de fenêtre surgissante : marche aussi dans l'appli installée) :
//  1. bouton « Se connecter avec nuagepean » : code_verifier PKCE gardé sur l'appareil (localStorage), puis la page part
//     sur <API>/auth/v1/authorize?provider=custom:nuagepean&redirect_to=<cette page>&code_challenge=… ;
//  2. GoTrue envoie au dashboard (mot de passe nuagepean), qui revient sur <API>/auth/v1/callback ; GoTrue relie le compte
//     par e-mail vérifié (compte Vocab habituel : même UUID, même progression, même rôle) ou en crée un (nouveau venu) ;
//  3. GoTrue revient ici avec ?code=… : échangé contre la session (/auth/v1/token?grant_type=pkce), puis le compte s'ouvre
//     comme après une connexion par e-mail. L'adresse est nettoyée tout de suite (le code ne sert qu'une fois).
// Accès : le claim nuage_apps (liste des applis permises, copiée par GoTrue dans user_metadata.custom_claims) doit
// contenir « vocab » ; sinon message « Ton compte nuagepean n'a pas accès à vocab » et déconnexion. Claim absent :
// accès laissé (ancienne configuration du dashboard).
const NUAGE_PROVIDER = "custom:nuagepean";
const NUAGE_DASH = "https://dashboard.nuagepean.fr";
const NUAGE_APP = "vocab";
// Étape 109 (D-vocab-10) : « Continuer avec Google » passe par nuagepean (juleseg/dashboard, contrats/connexion.md) : même
// adresse de départ, ouverte par <dashboard>/avec-google?suite=…, qui va droit chez Google. Aucun client Google dans Vocab.
const NUAGE_GOOGLE = NUAGE_DASH + "/avec-google?suite=";
const NUAGE_G_LOGO = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.99 23.99 0 0 0 0 24c0 3.87.92 7.53 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const NUAGE_LS = "vocabfr.nuage:pkce";        // { v: code_verifier, at: heure du départ }
const NUAGE_MAX_MS = 15 * 60 * 1000;          // retour accepté pendant 15 min

const NuageSSO = (() => {
  // --- Adresse de l'API (même lecture que Supa, js/storage-supabase.js) ---
  function api() {
    const c = (window.APP_CONFIG && typeof window.APP_CONFIG === "object") ? window.APP_CONFIG : {};
    const url = String(c.SUPABASE_URL || "").trim(), key = String(c.SUPABASE_ANON_KEY || "").trim();
    if (!/^https:\/\/\S+$/.test(url) || key.length < 20) return null;
    return { url: url.replace(/\/+$/, ""), key };
  }
  const b64url = bytes => btoa(String.fromCharCode.apply(null, Array.from(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  async function challengeOf(v) {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
    return b64url(new Uint8Array(d));
  }
  // Page de retour : la page de l'appli elle-même (même origine, sans ?… ni #…).
  function returnUrl() { return location.origin + location.pathname; }
  function lsGet() { try { return JSON.parse(localStorage.getItem(NUAGE_LS) || "null"); } catch (e) { return null; } }
  // Page ouverte par le retour de nuagepean ? Lu au chargement, avant que takeReturn nettoie l'adresse : l'écran
  // d'installation (js/installer.js, étape 103) ne doit pas couvrir la fin de la connexion.
  const returning = (() => {
    const has = s => { const p = new URLSearchParams(s); return p.has("code") || p.has("error"); };
    const st = lsGet();
    return !!st && Date.now() - (Number(st.at) || 0) < NUAGE_MAX_MS &&
      (has(location.search || "") || has(String(location.hash || "").replace(/^#/, "")));
  })();
  function lsDel() { try { localStorage.removeItem(NUAGE_LS); } catch (e) {} }

  // --- 1. Départ vers le dashboard ---
  let leaving = false;
  async function start(google) {
    if (leaving || auth.busy) return;
    const a = api();
    if (!a || !window.crypto || !crypto.subtle) { authError("auth.err.server"); return; }
    if (navigator.onLine === false) { authError("auth.err.net"); return; }
    leaving = true;
    try {
      const raw = new Uint8Array(48);
      crypto.getRandomValues(raw);
      const v = b64url(raw);
      localStorage.setItem(NUAGE_LS, JSON.stringify({ v, at: Date.now() }));
      const q = new URLSearchParams({
        provider: NUAGE_PROVIDER, redirect_to: returnUrl(),
        code_challenge: await challengeOf(v), code_challenge_method: "s256"
      });
      const url = a.url + "/auth/v1/authorize?" + q.toString();
      renderLeaving(google);
      location.assign(google ? NUAGE_GOOGLE + encodeURIComponent(url) : url);
    } catch (e) { leaving = false; authError("auth.err.server"); }
  }
  function renderLeaving(google) {
    const b = document.querySelector(".nu-btn"), g = document.querySelector(".nu-google");
    if (b) b.disabled = true;
    if (g) g.disabled = true;
    if (google) { if (g) g.querySelector("span").textContent = t("nu.gLeaving"); }
    else if (b) b.textContent = t("nu.leaving");
  }
  // Touche Retour depuis nuagepean ou Google : le navigateur peut rendre la page telle quelle, boutons éteints. On les rallume.
  window.addEventListener("pageshow", e => {
    if (!e.persisted || !leaving) return;
    leaving = false;
    const b = document.querySelector(".nu-btn"), g = document.querySelector(".nu-google");
    if (b) { b.disabled = false; b.textContent = t("nu.login"); }
    if (g) { g.disabled = false; g.querySelector("span").textContent = t("nu.google"); }
  });

  // --- 3. Retour du dashboard (appelé par js/app.js, avant la reprise de la session gardée) ---
  // Renvoie null (rien à faire), { session, isNew } (connecté), { denied: true } ou { error: clé i18n }.
  function cleanUrl(dropHash) {
    try { history.replaceState(history.state, "", location.pathname + (dropHash ? "" : location.hash)); } catch (e) {}
  }
  function appsOf(user) {
    const m = (user && user.user_metadata) || {};
    let c = m.custom_claims && m.custom_claims.nuage_apps;
    if (c === undefined && user && Array.isArray(user.identities)) {
      const idt = user.identities.find(i => i && i.provider === NUAGE_PROVIDER);
      const d = idt && idt.identity_data;
      c = d && d.custom_claims && d.custom_claims.nuage_apps;
    }
    if (typeof c === "string") c = c.split(/[\s,]+/).filter(Boolean);
    return Array.isArray(c) ? c.map(x => String(x).toLowerCase()) : null;
  }
  async function takeReturn() {
    const q = new URLSearchParams(location.search || "");
    const h = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
    const code = q.get("code");
    const err = q.get("error") || h.get("error");
    if (!code && !err) return null;
    const st = lsGet();
    if (!st) return null;   // pas un retour de nuagepean parti d'ici : adresse laissée telle quelle
    lsDel();
    cleanUrl(!!h.get("error"));
    if (err) {
      const d = String(q.get("error_description") || h.get("error_description") || err);
      return { error: /access_denied|cancel/i.test(err + " " + d) ? "nu.err.cancel" : "nu.err.provider", detail: d };
    }
    if (!st.v || !(Date.now() - (Number(st.at) || 0) < NUAGE_MAX_MS)) return { error: "nu.err.expired" };
    const a = api();
    if (!a || !Supa.client()) return { error: "auth.err.server" };
    let d = null;
    try {
      const r = await withTimeout(fetch(a.url + "/auth/v1/token?grant_type=pkce", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: a.key, Authorization: "Bearer " + a.key },
        body: JSON.stringify({ auth_code: code, code_verifier: st.v })
      }), 15000);
      d = await r.json().catch(() => null);
      if (!r.ok || !d || !d.access_token || !d.refresh_token) return { error: "nu.err.provider", detail: d && (d.msg || d.error_description || d.message) };
    } catch (e) { return { error: "auth.err.net" }; }
    let session = null;
    try {
      const r = await withTimeout(Supa.client().auth.setSession({ access_token: d.access_token, refresh_token: d.refresh_token }), 15000);
      if (r && r.error) throw r.error;
      session = r && r.data && r.data.session;
    } catch (e) { return { error: sbErrKind(e) === "net" ? "auth.err.net" : "auth.err.server" }; }
    if (!session) return { error: "auth.err.server" };
    const apps = appsOf(session.user);
    if (apps && !apps.includes(NUAGE_APP)) { await Supa.signOut(); return { denied: true }; }
    // Compte créé à l'instant par cette connexion (nouveau venu) : tutoriel et invitation aux notifications, comme une création.
    const created = Date.parse(session.user.created_at || "") || 0;
    const isNew = Date.now() - created < 10 * 60 * 1000 && (session.user.identities || []).length <= 1;
    return { session, isNew };
  }
  // Ouverture du compte après le retour (js/app.js). false : rien ouvert (erreur déjà mise dans auth.err).
  async function enter(r) {
    if (!r) return false;
    if (r.denied) { auth.err = { key: "nu.err.denied", vars: null }; return false; }
    if (r.error) { auth.err = { key: r.error, vars: null }; return false; }
    auth.loginVia = "nuage";
    auth.lastPin = "";
    if (r.isNew) {
      try {
        const p = await Supa.myProfile();
        const id = normId(p && p.identifiant);
        if (id) { Tutorial.markNew(id); if (typeof AccNotif !== "undefined") AccNotif.markNew(id); }
      } catch (e) {}
    }
    await enterSupabase(r.session, null);
    return true;
  }

  // --- Écran de connexion : gros bouton nuagepean en haut, Google en dessous (étape 109) ---
  function renderLogin(root) {
    const box = el("div", "card nu-card");
    const b = el("button", "btn primary nu-btn", t("nu.login"));
    b.type = "button";
    b.addEventListener("click", () => start(false));
    box.appendChild(b);
    box.appendChild(el("div", "hint nu-hint", t("nu.loginHint")));
    const g = el("button", "btn nu-google");
    g.type = "button";
    g.innerHTML = NUAGE_G_LOGO;
    g.appendChild(el("span", null, t("nu.google")));
    g.addEventListener("click", () => start(true));
    box.appendChild(g);
    root.appendChild(box);
    root.appendChild(el("div", "nu-or", t("nu.or")));
  }
  // Écran « Ajoute ton e-mail » (ancien compte identifiant + PIN) : bandeau.
  function upgradeBanner() { return el("div", "nu-banner", t("nu.upBanner")); }

  // --- Tickets (Réglages → Aide) : les tickets vivent dans le dashboard, Vocab n'en garde aucun ---
  // page = adresse du dernier écran ouvert avant les Réglages (sinon l'écran courant).
  let lastPage = "";
  function notePage() {
    const h = String(location.hash || "").replace(/^#/, "");
    if (!/^reglages/.test(h)) lastPage = location.origin + location.pathname + location.hash;
  }
  function ticketUrl() {
    const page = lastPage || (location.origin + location.pathname + location.hash);
    return NUAGE_DASH + "/tickets/nouveau?app=" + NUAGE_APP + "&page=" + encodeURIComponent(page);
  }
  function renderTicketCard() {
    const card = $("#nuageTicketCard");
    if (!card) return;
    card.hidden = auth.mode !== "supabase";
    if (card.hidden) return;
    card.textContent = "";
    card.appendChild(el("h2", null, "🛠️ " + t("nu.tkTitle")));
    card.appendChild(el("p", "muted", t("nu.tkHelp")));
    const btns = el("div", "btns");
    const a = el("a", "btn", t("nu.tkOpen"));
    a.href = ticketUrl(); a.target = "_blank"; a.rel = "noopener";
    a.addEventListener("click", () => { a.href = ticketUrl(); });
    btns.appendChild(a);
    card.appendChild(btns);
  }
  try { notePage(); window.addEventListener("hashchange", notePage); } catch (e) {}

  return { returning, start, takeReturn, enter, renderLogin, upgradeBanner, renderTicketCard, ticketUrl, appsOf };
})();
