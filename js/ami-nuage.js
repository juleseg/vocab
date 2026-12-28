"use strict";

// === CODE DE PROFIL NUAGEPEAN ET AMIS COMMUNS À TOUTES LES APPLIS (ÉTAPE 106) ===
// Règles : juleseg/dashboard, contrats/amis.md. Serveur : fonction edge « amis » (branche truenas, functions/amis) et
// sql/etape106.sql. La clé du dashboard ne quitte jamais le serveur ; l'appli n'envoie que sa session.
//  - Compte déjà connecté avec nuagepean : son code de profil (K7M2-9QXA) est affiché dans la carte « Mon lien d'ajout »,
//    gardé sur l'appareil (« vocabfr.aminuage:<identifiant> » = { code, lien }) pour s'afficher aussi hors ligne.
//  - À l'ouverture de l'écran Amis (au plus une fois par minute), le serveur applique tout de suite mes amitiés du dashboard
//    (sinon : toutes les 5 minutes).
//  - Le champ « Ajouter un ami » accepte aussi un code. Un code peut ressembler à un identifiant (8 caractères) :
//    écrit en deux blocs de 4, il est d'abord lu comme un code ; en un seul bloc, d'abord comme un identifiant.
const AmiNuage = (() => {
  const EVERY_MS = 60000;
  const C = "[23456789a-hjkmnp-z]{4}";                    // alphabet du dashboard : sans 0, 1, I, L, O
  const RX_CODE = new RegExp("^" + C + "[\\s-]+" + C + "$", "i"), RX_MAYBE = new RegExp("^" + C + C + "$", "i");
  let last = 0, busy = false;

  function me() { try { return Storage.getUser() || ""; } catch (e) { return ""; } }
  function key(u) { return "vocabfr.aminuage:" + u; }
  function mine() {
    try { const m = JSON.parse(localStorage.getItem(key(me())) || "null"); return m && m.code ? m : null; } catch (e) { return null; }
  }
  async function call(body) {
    const r = await withTimeout(Supa.client().functions.invoke("amis", { body }), 25000);
    if (r && r.error) throw r.error.name === "FunctionsFetchError" ? { hint: "net" } : r.error;
    return (r && r.data) || {};
  }

  // Mon code et mes amitiés du dashboard. Jamais d'erreur visible : on réessaie à la prochaine ouverture.
  async function refresh() {
    if (busy || !Friends.on() || navigator.onLine === false || Date.now() - last < EVERY_MS) return;
    const u = me(), old = mine();
    busy = true; last = Date.now();
    try {
      const r = await call({ action: "mine" });
      if (me() !== u || !r.ok) return;
      try {
        if (r.linked) localStorage.setItem(key(u), JSON.stringify({ code: r.code, lien: r.lien }));
        else localStorage.removeItem(key(u));
      } catch (e) {}
      if (r.changed) Friends.load();
      else if ((old && old.code) !== (r.linked ? r.code : null) && currentScreen === "friends") renderFriends();
    } catch (e) {
    } finally { busy = false; }
  }
  function reset() { last = 0; }

  // Demande avec un code. Erreurs lancées comme celles des fonctions SQL ({ hint } → am.err.<hint>).
  async function add(code) {
    const r = await call({ action: "add", code });
    if (!r.ok) throw { hint: r.error === "soi_meme" ? "self" : "nu_" + (r.error || "indisponible") };
    return { nuage: true, etat: r.etat, nom: r.nom };
  }
  const hintOf = e => String((e && e.hint) || "");
  // Envoi depuis le champ « Ajouter un ami » : text = ce qui est tapé, byIdent = demande par identifiant (ou null).
  async function send(text, byIdent) {
    const s = String(text || "").trim();
    if (RX_CODE.test(s)) {
      try { return await add(s); }
      catch (e) {
        if (!byIdent || !["nu_code_inconnu", "nu_non_relie"].includes(hintOf(e))) throw e;
        try { return await byIdent(); } catch (e2) { throw hintOf(e2) === "notfound" ? e : e2; }
      }
    }
    try { return await byIdent(); }
    catch (e) {
      if (hintOf(e) !== "notfound" || !RX_MAYBE.test(s)) throw e;
      try { return await add(s); }
      catch (e2) { throw /\d/.test(s) || hintOf(e2) === "self" ? e2 : e; }   // sans chiffre : sûrement un identifiant mal tapé
    }
  }
  function isCode(text) { return RX_CODE.test(String(text || "").trim()); }

  // Bloc « Mon code nuagepean » de la carte « Mon lien d'ajout » (null : compte pas relié).
  function block() {
    const m = mine();
    if (!m) return null;
    const b = el("div", "an-box");
    b.append(el("div", "an-t", t("amn.title")), el("div", "an-code", m.code), el("p", "muted", t("amn.help")));
    const btns = el("div", "btns al-btns");
    [[t("amn.copy"), () => AmiLien.copy(m.code, t("amn.copied"))],
     [t("aml.share"), () => AmiLien.share(m.lien, t("amn.shareText", { code: m.code }))],
     ["📷 " + t("aml.qr"), () => AmiLien.showQr(m.lien, m.code, t("amn.qrHelp"))]].forEach(([label, fn]) => {
      const x = el("button", "btn", label);
      x.type = "button";
      x.addEventListener("click", fn);
      btns.appendChild(x);
    });
    b.appendChild(btns);
    return b;
  }

  return { refresh, reset, send, isCode, block, mine };
})();
