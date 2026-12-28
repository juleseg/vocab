"use strict";

// === AJOUTER UN AMI AVEC UN LIEN OU UN QR CODE, MÊME SANS INTERNET (ÉTAPE 97) ===
// Script SQL : claude/supabase-etape97.sql (table friend_links, fonctions friend_link_mine / friend_link_register /
// friend_link_reset / friend_link_use). Mode Supabase seulement.
//
// Mon lien d'ajout : https://vocab.nuagepean.fr/#ami=<identifiant>.<jeton>
//  - Le jeton (22 caractères au hasard) est créé par l'APPAREIL : le lien et son QR code s'affichent même hors ligne.
//    Il est enregistré en ligne dès qu'il y a Internet (friend_link_register). Avant cela, celui qui l'ouvre envoie une
//    demande qui sera acceptée toute seule à l'enregistrement.
//  - Un compte connecté en ligne sans jeton sur cet appareil reprend son jeton en ligne (friend_link_mine) : même lien
//    sur tous ses appareils, sinon il en crée un.
//  - « Changer de lien » (friend_link_reset) : les anciens liens ne marchent plus (ils envoient une demande normale).
//    Hors ligne : le nouveau lien est affiché tout de suite, le changement part à la prochaine connexion.
// Lien ouvert (sur cet appareil, même hors ligne, même avant la connexion) :
//  - lu dès le chargement de la page (avant js/app.js), gardé dans localStorage « vocabfr.amilien:recus », l'adresse
//    devient #amis ;
//  - envoyé dès qu'un compte est connecté en ligne (friend_link_use) : amis tout de suite, sans demande à accepter.
//    Hors ligne : la carte « Mon lien d'ajout » montre « En attente de connexion » (avec ✕ pour l'annuler).
//  - Relance : au lancement (Friends.start), au retour d'Internet (événement online) et au retour au premier plan.
// Sur l'appareil : « vocabfr.amilien:<identifiant> » = { tok, reg (0 pas encore enregistré, 1 enregistré), reset (1 =
// changement à envoyer) } ; « vocabfr.amilien:recus » = [{ id, tok, at, u }] (u = compte connecté à l'ouverture, ou "").
const AL_URL = "https://vocab.nuagepean.fr/";
const AL_RECUS_MAX = 20;

const AmiLien = (() => {
  const RX = /^#?ami=([a-z0-9-]{2,20})\.([A-Za-z0-9_-]{16,64})$/;
  let busy = false, missing = false, lastSync = 0;

  function ls(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function me() { try { return Storage.getUser() || ""; } catch (e) { return ""; } }
  function on() { try { return auth.mode === "supabase" && !!auth.sbUid && !!Supa.client() && !!me(); } catch (e) { return false; } }
  function online() { return navigator.onLine !== false; }
  function mineKey() { return "vocabfr.amilien:" + me(); }
  function newTok() {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    let s = "";
    b.forEach(x => { s += String.fromCharCode(x); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function mine() { const m = ls(mineKey(), null); return m && typeof m.tok === "string" && RX.test("ami=a0." + m.tok) ? m : null; }
  // Mon jeton : celui de l'appareil, sinon un nouveau (pas encore enregistré).
  function ensureMine() {
    let m = mine();
    if (!m) { m = { tok: newTok(), reg: 0, reset: 0 }; lsSet(mineKey(), m); }
    return m;
  }
  function link() { const id = me(); return id ? AL_URL + "#ami=" + id + "." + ensureMine().tok : ""; }

  // --- Lien ouvert ---
  function recus() { return (Array.isArray(ls("vocabfr.amilien:recus", [])) ? ls("vocabfr.amilien:recus", []) : []).filter(x => x && typeof x.id === "string" && typeof x.tok === "string"); }
  function setRecus(a) { lsSet("vocabfr.amilien:recus", a.slice(-AL_RECUS_MAX)); }
  function mineRecus() { const u = me(); return recus().filter(x => !x.u || x.u === u); }
  function capture() {
    let h = "";
    try { h = decodeURIComponent(location.hash || ""); } catch (e) { h = location.hash || ""; }
    const m = RX.exec(h.trim());
    if (!m) return false;
    const id = m[1], tok = m[2], u = me();
    const a = recus().filter(x => !(x.id === id && (!x.u || x.u === u)));
    if (id !== u) a.push({ id, tok, at: Date.now(), u });
    setRecus(a);
    try { history.replaceState(null, "", location.pathname + location.search + "#amis"); } catch (e) { try { location.hash = "#amis"; } catch (e2) {} }
    if (u && id === u) { try { toast(t("am.err.self")); } catch (e) {} }
    else if (u) { try { toast(t(online() ? "aml.opened" : "aml.openedOff", { id })); } catch (e) {} setTimeout(sync, 300); }
    return true;
  }
  function drop(x) {
    setRecus(recus().filter(y => !(y.id === x.id && y.tok === x.tok && (y.u || "") === (x.u || ""))));
    rerender();
  }

  // --- En ligne ---
  async function rpc(name, args) {
    const r = await withTimeout(Supa.client().rpc(name, args || {}), 15000);
    if (r && r.error) throw r.error;
    return r ? r.data : null;
  }
  function hint(e) { return String((e && e.hint) || ""); }
  function isNet(e) { try { return sbErrKind(e) === "net"; } catch (x) { return !online(); } }
  function isMissing(e) { try { return alIsMissing(e); } catch (x) { return false; } }
  function errText(e) {
    const h = hint(e);
    if (h && I18N.fr["am.err." + h]) return t("am.err." + h, { m: 20 });
    if (isMissing(e)) return t("aml.missing");
    if (isNet(e)) return t("am.err.net");
    return t("am.err.other");
  }
  function rerender() {
    try { if (currentScreen === "friends") renderFriends(); else if (currentScreen === "about") renderAbout(); } catch (e) {}
  }
  // Mon jeton : enregistré (ou repris en ligne, ou changé). Renvoie les identifiants acceptés tout seuls.
  async function syncMine() {
    const key = mineKey();
    let m = mine();
    if (!m) {
      const r = await rpc("friend_link_mine");
      if (me() && mineKey() === key && r && typeof r.token === "string" && !mine()) { lsSet(key, { tok: r.token, reg: 1, reset: 0 }); return []; }
      m = ensureMine();
    }
    if (m.reg && !m.reset) return [];
    for (let i = 0; i < 3; i++) {
      try {
        const r = await rpc(m.reset ? "friend_link_reset" : "friend_link_register", { p_token: m.tok });
        const cur = mine();
        if (cur && cur.tok === m.tok) lsSet(key, { tok: m.tok, reg: 1, reset: 0 });
        return Array.isArray(r && r.accepted) ? r.accepted : [];
      } catch (e) {
        if (!["taken", "revoked", "bad_token"].includes(hint(e))) throw e;
        m = { tok: newTok(), reg: 0, reset: m.reset }; lsSet(key, m);   // jeton refusé : un autre
      }
    }
    return [];
  }
  async function useOne(x) {
    try {
      const r = await rpc("friend_link_use", { p_identifiant: x.id, p_token: x.tok });
      drop(x);
      const id = (r && r.identifiant) || x.id, res = (r && r.result) || "sent";
      toast(t("aml.res." + res, { id }));
      if (res === "accepted") { try { Activity.log("friend_accept", { target: id, via: "link" }); } catch (e) {} }
      else if (res !== "already") { try { Activity.log("friend_request", { target: id, via: "link" }); } catch (e) {} }
      return true;
    } catch (e) {
      if (isNet(e)) return false;
      if (isMissing(e)) { missing = true; return false; }
      drop(x);
      toast(x.id + " : " + errText(e));
      return true;
    }
  }
  async function sync() {
    if (busy || !on() || !online()) return;
    busy = true; lastSync = Date.now();
    let changed = false;
    try {
      try {
        const acc = await syncMine();
        missing = false;
        if (acc.length) { changed = true; toast(t("aml.autoAccepted", { ids: acc.join(", ") })); }
      } catch (e) { if (isMissing(e)) missing = true; }
      if (!missing) for (const x of mineRecus()) { if (x.id === me()) { drop(x); continue; } if (await useOne(x)) changed = true; }
    } finally { busy = false; }
    if (changed) { try { Friends.load(); Friends.refreshBadge(); } catch (e) {} }
    rerender();
  }
  function start() { missing = false; setTimeout(sync, 1500); }

  // --- Partager / copier ---
  function copy(text, okText) {
    const done = ok => toast(ok ? okText || t("aml.copied") : t("about.copyFail", { url: text }));
    const legacy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0"; ta.style.top = "0";
        document.body.appendChild(ta);
        ta.select(); ta.setSelectionRange(0, text.length);
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (e) { return false; }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(() => done(true), () => done(legacy())); return; }
    } catch (e) {}
    done(legacy());
  }
  async function share(url, text) {
    const data = { title: t("appTitle"), text, url };
    let can = false;
    try { can = !!navigator.share && (!navigator.canShare || navigator.canShare(data)); } catch (e) { can = false; }
    if (!can) { copy(url); return; }
    try { await navigator.share(data); } catch (e) { if (!(e && e.name === "AbortError")) copy(url); }
  }
  function showQr(url, name, help) {
    const body = el("div", "al-qrbox");
    const q = QR.svg(url, 260);
    if (q) { q.setAttribute("aria-label", t("aml.qrAlt", { id: name })); body.appendChild(q); }
    body.appendChild(el("div", "al-qrid", name));
    body.appendChild(el("p", "muted", help));
    openModal("📷 " + t("aml.qrTitle"), body, [{ label: t("aml.close") }]);
  }
  function askReset() {
    openModal(t("aml.reset"), el("p", null, t("aml.resetAsk")), [
      { label: t("cancel") },
      { label: t("aml.reset"), kind: "danger", onClick: () => {
        lsSet(mineKey(), { tok: newTok(), reg: 0, reset: 1 });
        toast(t(online() ? "aml.resetDone" : "aml.resetOff"));
        rerender(); sync();
      } }
    ]);
  }

  // --- Carte « Mon lien d'ajout » (écran Amis et À propos) ---
  function card(where) {
    if (!me() || auth.mode !== "supabase") return null;
    const c = el("div", "card al-card");
    c.appendChild(el("h2", null, "🔗 " + t("aml.title")));
    c.appendChild(el("p", "muted", t("aml.help")));
    const btns = el("div", "btns al-btns");
    const bS = el("button", "btn primary", t("aml.share")), bC = el("button", "btn", t("aml.copy")), bQ = el("button", "btn", "📷 " + t("aml.qr"));
    [bS, bC, bQ].forEach(b => { b.type = "button"; });
    bS.addEventListener("click", () => share(link(), t("aml.shareText", { id: me() })));
    bC.addEventListener("click", () => copy(link()));
    bQ.addEventListener("click", () => showQr(link(), me(), t("aml.qrHelp")));
    btns.append(bS, bC, bQ);
    c.appendChild(btns);
    const m = ensureMine();
    if (missing) c.appendChild(el("p", "hint q-err", t("aml.missing")));
    else if (!m.reg || m.reset) c.appendChild(el("p", "hint", t(m.reset ? "aml.resetPending" : "aml.notReg")));
    const pend = mineRecus().filter(x => x.id !== me());
    if (pend.length) {
      const box = el("div", "al-pend");
      box.appendChild(el("div", "al-pend-t", t(online() && on() ? "aml.pendSending" : "aml.pendOff")));
      pend.forEach(x => {
        const row = el("div", "al-pend-row");
        row.appendChild(el("span", "al-pend-id", x.id));
        const b = el("button", "link-btn", "✕");
        b.type = "button"; b.title = t("aml.pendCancel"); b.setAttribute("aria-label", t("aml.pendCancel") + " : " + x.id);
        b.addEventListener("click", () => drop(x));
        row.appendChild(b);
        box.appendChild(row);
      });
      c.appendChild(box);
    }
    if (where !== "about") {
      const r = el("button", "link-btn al-reset", t("aml.reset"));
      r.type = "button";
      r.addEventListener("click", askReset);
      c.appendChild(r);
      const nu = typeof AmiNuage !== "undefined" ? AmiNuage.block() : null;   // étape 106 : mon code nuagepean
      if (nu) c.appendChild(nu);
    }
    return c;
  }

  // Lien ouvert dans l'appli déjà lancée (ou au chargement).
  try { capture(); } catch (e) {}
  try {
    window.addEventListener("hashchange", () => { try { capture(); } catch (e) {} });
    window.addEventListener("online", () => setTimeout(sync, 1000));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Date.now() - lastSync > 60000) sync(); });
  } catch (e) {}

  return { link, card, sync, start, capture, pending: () => mineRecus().length, waiting: () => recus().length, copy, share, showQr };
})();
