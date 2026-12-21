"use strict";

// ====================================================================================================
// js/compte-email.js — COMPTES PAR E-MAIL (ÉTAPE 95)
// Chargé juste après js/connexion-locale.js. Au chargement : rien (objet MailAuth seulement).
// Appelé par js/auth.js (renderAuth, enterSupabaseRun, openChangePin) et js/connexion-locale.js (fenêtre « mot de passe
// changé »), toujours avec typeof MailAuth !== "undefined".
// ====================================================================================================

// === COMPTES PAR E-MAIL (ÉTAPE 95) ===
// Avec le serveur (mode "supabase"), l'écran de connexion passe aux vrais e-mails :
//  - Connexion : e-mail + mot de passe. Un ancien compte se connecte encore avec identifiant + PIN (pas de @), puis
//    l'écran obligatoire « Ajoute ton e-mail » s'ouvre (upgrade) : e-mail + mot de passe, code reçu par e-mail.
//  - Création : identifiant (vu par les amis) + e-mail + mot de passe ; le compte s'ouvre après le code reçu par e-mail.
//  - Mot de passe oublié : e-mail → code à 6 chiffres → nouveau mot de passe.
// Les codes (6 chiffres, 15 minutes) sont faits, envoyés (Gmail) et vérifiés par GoTrue (service auth du TrueNAS).
// Code faux ou expiré : même réponse du serveur, d'où un seul message (mail.err.code).
// Vues de l'écran de connexion (auth.view) : login, create, code, forgot, reset, upgrade.
const MAIL_PWD_MIN = 8;   // longueur minimale du mot de passe (même valeur que GOTRUE_PASSWORD_MIN_LENGTH)

const MailAuth = (() => {
  // st : ce qui attend un code. kind = "signup" | "recovery" | "email_change" ; mail ; pwd ; id ; target ; session
  // (mot de passe oublié : session obtenue par le code, gardée si le nouveau mot de passe est refusé) ; upId, upTarget.
  let st = {};
  let mail = "", code = "";
  const VIEWS = ["login", "create", "code", "forgot", "reset", "upgrade"];

  const validMail = m => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(m || "").trim()) && !/@vocab\.local$/i.test(String(m).trim());
  const errKey = k => ({ net: "auth.err.net", exists: "auth.err.exists", wrong: "mail.err.wrong", code: "mail.err.code",
    weak: "mail.err.weak", rate: "mail.err.rate", mailUsed: "mail.err.mailUsed", mailBad: "mail.err.mailBad",
    confirm: "auth.err.confirm", same: "mail.err.same" }[k] || "auth.err.server");
  const fail = e => authError(errKey(sbErrKind(e)));

  // --- Champs ---
  // Champ mot de passe avec un bouton 👁 pour l'afficher ou le masquer (étape 96). Renvoie le bloc (champ + bouton).
  function pwdInput(value, onInput, ac) {
    const wrap = el("div", "pwd-wrap");
    const i = el("input", "input");
    i.type = "password"; i.value = value || ""; i.autocomplete = ac || "new-password"; i.spellcheck = false;
    i.setAttribute("autocapitalize", "off"); i.setAttribute("autocorrect", "off");
    i.addEventListener("input", () => onInput(i.value));
    const eye = el("button", "pwd-eye", "👁");
    eye.type = "button";
    const sync = () => {
      const shown = i.type === "text";
      eye.textContent = shown ? "🙈" : "👁";
      eye.setAttribute("aria-label", t(shown ? "mail.hidePwd" : "mail.showPwd"));
      eye.title = t(shown ? "mail.hidePwd" : "mail.showPwd");
      eye.setAttribute("aria-pressed", shown ? "true" : "false");
    };
    eye.addEventListener("mousedown", e => e.preventDefault());   // le champ garde le curseur
    eye.addEventListener("click", () => { i.type = i.type === "password" ? "text" : "password"; sync(); });
    sync();
    wrap.append(i, eye);
    return wrap;
  }
  function mailInput(value, onInput) {
    const i = el("input", "input");
    i.type = "email"; i.value = value || ""; i.autocomplete = "email"; i.spellcheck = false; i.inputMode = "email";
    i.setAttribute("autocapitalize", "off"); i.setAttribute("autocorrect", "off");
    i.addEventListener("input", () => onInput(i.value.trim()));
    return i;
  }
  function codeInput(value, onInput) {
    const i = el("input", "input auth-pin mail-code");
    i.type = "text"; i.inputMode = "numeric"; i.pattern = "[0-9]*"; i.maxLength = 6; i.autocomplete = "one-time-code";
    i.value = value || "";
    i.addEventListener("input", () => { i.value = i.value.replace(/\D/g, "").slice(0, 6); onInput(i.value); });
    return i;
  }
  function rememberBox() {
    const rem = el("label", "check");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = rememberMe();
    cb.addEventListener("change", () => setRememberMe(cb.checked));
    rem.append(cb, el("span", null, t("auth.remember")));
    return rem;
  }
  function card(root, titleKey) {
    const box = el("div", "card");
    box.appendChild(el("h2", null, t(titleKey)));
    if (auth.msg) box.appendChild(el("div", "auth-msg", t(auth.msg.key, auth.msg.vars)));
    if (auth.err) box.appendChild(authErrBox());
    root.appendChild(box);
    return box;
  }
  // Boutons : principal + liens. links = [[clé, action], …]. Entrée dans un champ = bouton principal.
  function buttons(root, box, mainKey, onMain, links) {
    const go = () => { if (!auth.busy) onMain(); };
    box.querySelectorAll("input.input").forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } }));
    const btns = el("div", "btns");
    const b = el("button", "btn primary", t(mainKey));
    b.addEventListener("click", go);
    btns.appendChild(b);
    (links || []).forEach(([k, fn]) => {
      const l = el("button", "link-btn", t(k));
      l.addEventListener("click", () => { if (!auth.busy) fn(); });
      btns.appendChild(l);
    });
    root.appendChild(btns);
  }
  function go(view, msg) { auth.err = null; auth.msg = msg || null; code = ""; showAuth(view); }
  async function busy(fn) {
    if (auth.busy) return;
    auth.busy = true;
    try { await fn(); } finally { auth.busy = false; }
  }
  // Compte ouvert : vérificateur hors ligne (js/connexion-locale.js) avec l'e-mail.
  async function open(session, target, pwd, m) {
    await enterSupabase(session, target);
    const id = Storage.getUser();
    if (id && typeof ConnLocal !== "undefined" && !Supa.isLegacy(session.user)) ConnLocal.remember(id, pwd, session.user.id, m);
  }

  // --- Vues ---
  function render(root) {
    if (!VIEWS.includes(auth.view)) return false;
    ({ login: viewLogin, create: viewCreate, code: viewCode, forgot: viewForgot, reset: viewReset, upgrade: viewUpgrade })[auth.view](root);
    return true;
  }

  function viewLogin(root) {
    const f = auth.form;
    if (typeof NuageSSO !== "undefined") NuageSSO.renderLogin(root);   // étape 98 : « Se connecter avec nuagepean »
    const box = card(root, "auth.loginTitle");
    if (typeof ConnLocal !== "undefined") { const h = ConnLocal.hint(); if (h) box.insertBefore(h, box.children[1] || null); }
    const who = mailInput(f.id, v => { f.id = v; });
    who.type = "text"; who.autocomplete = "username";
    box.appendChild(formField(t("mail.who"), who));
    box.appendChild(formField(t("mail.pwd"), pwdInput(f.pin, v => { f.pin = v; }, "current-password"), false, t("mail.oldHint")));
    box.appendChild(rememberBox());
    buttons(root, box, "auth.login", doLogin, [
      ["mail.forgot", () => { mail = String(f.id || "").includes("@") ? String(f.id).trim() : ""; go("forgot"); }],
      ["auth.toCreate", () => { clearAuthForm(); mail = ""; go("create"); }]
    ]);
    root.appendChild(el("div", "hint auth-store", t("auth.storeSupa")));
  }
  async function doLogin() {
    const f = auth.form, who = String(f.id || "").trim(), pwd = f.pin || "";
    if (!who.includes("@")) {   // ancien compte : identifiant + PIN
      const id = normId(who);
      if (id.length < 2) { authError("mail.err.who"); return; }
      if (!validPin(pwd)) { authError("mail.err.legacyPin"); return; }
      await busy(() => sbLogin(id, pwd));
      return;
    }
    if (!validMail(who)) { authError("mail.err.mailBad"); return; }
    if (!pwd) { authError("mail.err.pwd"); return; }
    await busy(async () => {
      try {
        const session = await Supa.signInEmail(who, pwd);
        auth.lastPin = ""; auth.loginVia = "mail";
        clearAuthForm();
        await open(session, null, pwd, who);
      } catch (e) {
        const k = sbErrKind(e);
        // Serveur injoignable : mot de passe vérifié sur l'appareil (compte déjà connecté ici).
        if (k === "net" && !Storage.getUser() && typeof ConnLocal !== "undefined" && await ConnLocal.login(who, pwd)) return;
        if (k === "confirm") {   // compte créé mais code jamais saisi : nouveau code
          st = { kind: "signup", mail: who, pwd };
          try { await Supa.resendCode(who, "signup"); } catch (e2) {}
          go("code", { key: "mail.codeSent", vars: { mail: who } });
          return;
        }
        fail(e);
      }
    });
  }

  function viewCreate(root) {
    const f = auth.form;
    const top = root.querySelector(".auth-lang"); if (top) top.remove();   // langue de l'appli : dans le bloc des langues
    const box = card(root, "auth.createTitle");
    const idInp = textInput(f.id, "");
    idInp.autocomplete = "username"; idInp.spellcheck = false;
    idInp.setAttribute("autocapitalize", "off"); idInp.setAttribute("autocorrect", "off");
    idInp.addEventListener("input", () => { f.id = idInp.value; });
    box.appendChild(formField(t("auth.id"), idInp, false, t("mail.idHint")));
    box.appendChild(formField(t("mail.mail"), mailInput(mail, v => { mail = v; }), false, t("mail.mailHint")));
    box.appendChild(formField(t("mail.pwd"), pwdInput(f.pin, v => { f.pin = v; }), false, t("mail.pwdHint", { n: MAIL_PWD_MIN })));
    box.appendChild(formField(t("mail.pwd2"), pwdInput(f.pin2, v => { f.pin2 = v; })));
    box.appendChild(authLangBlock(f));
    box.appendChild(rememberBox());
    buttons(root, box, "auth.create", doCreate, [["auth.toLogin", () => { clearAuthForm(); go("login"); }]]);
  }
  function checkPwd(p1, p2) {
    if (String(p1 || "").length < MAIL_PWD_MIN) { authError("mail.err.weak", { n: MAIL_PWD_MIN }); return false; }
    if (p1 !== p2) { authError("mail.err.pwd2"); return false; }
    return true;
  }
  async function doCreate() {
    const f = auth.form, id = normId(f.id), m = String(mail || "").trim();
    if (!validId(id)) { authError("auth.err.id"); return; }
    if (!validMail(m)) { authError("mail.err.mailBad"); return; }
    if (!checkPwd(f.pin, f.pin2)) return;
    await busy(async () => {
      try {
        if (await Supa.usernameExists(id)) { authError("auth.err.exists"); return; }
        await Supa.signUpEmail(m, f.pin, id, state.settings.uiLang);
        st = { kind: "signup", mail: m, pwd: f.pin, id, target: { lang: f.target, support: f.support } };
        f.pin = ""; f.pin2 = "";
        go("code", { key: "mail.codeSent", vars: { mail: m } });
      } catch (e) { fail(e); }
    });
  }

  // Code reçu (création du compte, ou e-mail ajouté à un ancien compte).
  function viewCode(root) {
    const up = st.kind === "email_change";
    const box = card(root, up ? "mail.upTitle" : "mail.codeTitle");
    const ci = codeInput(code, v => { code = v; });
    box.appendChild(formField(t("mail.code"), ci, false, t("mail.codeHint")));
    buttons(root, box, "mail.validate", doCode, [
      ["mail.resend", resend],
      [up ? "mail.back" : "mail.changeMail", () => go(up ? "upgrade" : (st.id ? "create" : "login"))]
    ]);
    setTimeout(() => { try { ci.focus(); } catch (e) {} }, 0);
  }
  async function resend() {
    await busy(async () => {
      try { await Supa.resendCode(st.mail, st.kind); go(auth.view, { key: "mail.codeResent", vars: { mail: st.mail } }); }
      catch (e) { fail(e); }
    });
  }
  async function doCode() {
    if (!/^\d{6}$/.test(code)) { authError("mail.err.codeFmt"); return; }
    await busy(async () => {
      const s0 = st;
      if (s0.kind === "email_change") {
        try {
          await Supa.verifyCode(s0.mail, code, "email_change");
          await Supa.setPassword(s0.pwd);
          let s = null;
          try { const r = await Supa.client().auth.refreshSession(); s = r && r.data && r.data.session; } catch (e) {}
          if (!s) s = await Supa.session();
          st = {}; code = ""; clearAuthForm();
          await open(s, s0.upTarget, s0.pwd, s0.mail);
          toast(t("mail.upDone"));
        } catch (e) { fail(e); }
        return;
      }
      try {
        const session = await Supa.verifyCode(s0.mail, code, "signup");
        const meta = session.user.user_metadata || {};
        const id = normId(s0.id || meta.identifiant || "");
        if (id) {
          Tutorial.markNew(id);   // étape 40 : tutoriel lancé tout seul pour ce nouveau compte
          if (typeof AccNotif !== "undefined") AccNotif.markNew(id);   // étape 71
        }
        auth.loginVia = "create";
        st = {}; code = ""; clearAuthForm();
        await open(session, s0.target || null, s0.pwd, s0.mail);
        if (id) toast(t("auth.welcome", { id }));
      } catch (e) { fail(e); }
    });
  }

  // Mot de passe oublié : 1. e-mail.
  function viewForgot(root) {
    const box = card(root, "mail.forgotTitle");
    box.appendChild(el("p", null, t("mail.forgotText")));
    box.appendChild(formField(t("mail.mail"), mailInput(mail, v => { mail = v; })));
    box.appendChild(el("div", "hint", t("mail.forgotOld")));
    buttons(root, box, "mail.getCode", doForgot, [["mail.back", () => go("login")]]);
  }
  async function doForgot() {
    const m = String(mail || "").trim();
    if (!validMail(m)) { authError("mail.err.mailBad"); return; }
    await busy(async () => {
      try {
        await Supa.sendReset(m);
        st = { kind: "recovery", mail: m };
        auth.form.pin = ""; auth.form.pin2 = "";
        go("reset", { key: "mail.resetSent", vars: { mail: m } });
      } catch (e) { fail(e); }
    });
  }
  // 2. code + nouveau mot de passe.
  function viewReset(root) {
    const f = auth.form;
    const box = card(root, "mail.forgotTitle");
    if (!st.session) box.appendChild(formField(t("mail.code"), codeInput(code, v => { code = v; }), false, t("mail.codeHint")));
    box.appendChild(formField(t("mail.newPwd"), pwdInput(f.pin, v => { f.pin = v; }), false, t("mail.pwdHint", { n: MAIL_PWD_MIN })));
    box.appendChild(formField(t("mail.pwd2"), pwdInput(f.pin2, v => { f.pin2 = v; })));
    buttons(root, box, "mail.validate", doReset, st.session ? [] : [["mail.resend", resend], ["mail.back", () => go("forgot")]]);
  }
  async function doReset() {
    const f = auth.form;
    if (!st.session && !/^\d{6}$/.test(code)) { authError("mail.err.codeFmt"); return; }
    if (!checkPwd(f.pin, f.pin2)) return;
    await busy(async () => {
      try {
        if (!st.session) st.session = await Supa.verifyCode(st.mail, code, "recovery");
        await Supa.setPassword(f.pin);
        const s0 = st, pwd = f.pin;
        st = {}; code = ""; clearAuthForm();
        auth.loginVia = "mail";
        await open((await Supa.session()) || s0.session, null, pwd, s0.mail);
        toast(t("mail.pwdDone"));
      } catch (e) { fail(e); }
    });
  }

  // Ancien compte : e-mail + mot de passe obligatoires (le code part à la nouvelle adresse).
  function upgrade(id, target) {
    st = { kind: "email_change", upId: id, upTarget: target || null };
    mail = ""; clearAuthForm();
    showAuth("upgrade");
  }
  function viewUpgrade(root) {
    const f = auth.form;
    const box = card(root, "mail.upTitle");
    if (typeof NuageSSO !== "undefined") box.insertBefore(NuageSSO.upgradeBanner(), box.children[1] || null);   // étape 98
    box.appendChild(el("p", null, t("mail.upText", { id: st.upId || "" })));
    box.appendChild(formField(t("mail.mail"), mailInput(mail, v => { mail = v; }), false, t("mail.mailHint")));
    box.appendChild(formField(t("mail.pwd"), pwdInput(f.pin, v => { f.pin = v; }), false, t("mail.pwdHint", { n: MAIL_PWD_MIN })));
    box.appendChild(formField(t("mail.pwd2"), pwdInput(f.pin2, v => { f.pin2 = v; })));
    buttons(root, box, "mail.getCode", doUpgrade, [["account.logout", () => { st = {}; logout(); }]]);
  }
  async function doUpgrade() {
    const f = auth.form, m = String(mail || "").trim();
    if (!validMail(m)) { authError("mail.err.mailBad"); return; }
    if (!checkPwd(f.pin, f.pin2)) return;
    await busy(async () => {
      try {
        await Supa.setEmail(m);
        st.mail = m; st.pwd = f.pin;
        go("code", { key: "mail.codeSent", vars: { mail: m } });
      } catch (e) { fail(e); }
    });
  }

  // --- Réglages : changer de mot de passe ---
  function openChangePwd() {
    const f = { old: "", n1: "", n2: "" };
    const wrap = el("div");
    wrap.appendChild(formField(t("mail.oldPwd"), pwdInput("", v => { f.old = v; }, "current-password")));
    wrap.appendChild(formField(t("mail.newPwd"), pwdInput("", v => { f.n1 = v; }), false, t("mail.pwdHint", { n: MAIL_PWD_MIN })));
    wrap.appendChild(formField(t("mail.pwd2"), pwdInput("", v => { f.n2 = v; })));
    let close = null, run = false;
    close = openModal(t("mail.changeTitle"), wrap, [
      { label: t("cancel") },
      { label: t("save"), kind: "primary", onClick: () => {
        if (!run) { run = true; changePwd(f).then(done => { run = false; if (done && close) close(); }); }
        return false;
      } }
    ]);
  }
  async function changePwd(f) {
    if (String(f.n1).length < MAIL_PWD_MIN) { toast(t("mail.err.weak", { n: MAIL_PWD_MIN })); return false; }
    if (f.n1 !== f.n2) { toast(t("mail.err.pwd2")); return false; }
    if (f.n1 === f.old) { toast(t("mail.err.same")); return false; }
    const id = Storage.getUser();
    let s = null;
    try { s = await Supa.session(); } catch (e) { toast(errText(sbErrKind(e))); return false; }
    const m = s && s.user && s.user.email;
    if (!id || !m) return false;
    try { await Supa.signInEmail(m, f.old); }   // vérifie le mot de passe actuel
    catch (e) { const k = sbErrKind(e); toast(k === "wrong" ? t("mail.err.oldPwd") : t(errKey(k))); return false; }
    try { await Supa.setPassword(f.n1); }
    catch (e) { toast(t(errKey(sbErrKind(e)))); return false; }
    if (typeof ConnLocal !== "undefined" && auth.sbUid) ConnLocal.remember(id, f.n1, auth.sbUid, m);
    Activity.log("pin_change", { mail: true });
    toast(t("mail.pwdDone"));
    return true;
  }

  return { render, upgrade, openChangePwd, pwdInput };
})();
