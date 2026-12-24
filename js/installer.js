"use strict";

// === INSTALLATION OBLIGATOIRE (ÉTAPE 94, TÉLÉPHONE ET TABLETTE SEULEMENT DEPUIS L'ÉTAPE 103) ===
// Règle de Jules pour toutes ses applis (D-vocab-7, 22/12/2026) : sur ordinateur, le site s'ouvre normalement ; sur
// téléphone et tablette, seulement l'appli installée (icône sur l'écran d'accueil). Réglage que l'admin peut couper.
// - Ordinateur (mobile() faux) : jamais d'écran d'installation, quel que soit le réglage.
// - Retour de la connexion nuagepean (NuageSSO.returning, js/nuage-sso.js) : pas d'écran sur cette page, la connexion se termine.
// - Téléphone ou tablette, appli ouverte dans un onglet (pas en mode standalone / fullscreen / minimal-ui) sur le vrai site (https, hors
//   juleseg.github.io qui a sa propre page de déménagement, js/demenagement.js) : écran plein « Installe Vocab »
//   (#instGate) par-dessus tout. Le reste de la page est rendu inerte (inert + aria-hidden), l'appli ne sert plus.
// - Bouton « Installer l'appli » quand le navigateur le propose (événement beforeinstallprompt, gardé dès pwa.js dans
//   window.vocabBip) : la demande part dans le geste ; acceptée → « C'est installé ! Ouvre Vocab depuis son icône ».
//   Sinon : les étapes pour CET appareil (Android Chrome / Samsung / Firefox, iPhone-iPad Safari ou Chrome ;
//   navigateurs d'autres applis : « ouvre dans Chrome »), avec « Autres appareils » pour toutes les voir.
//   Android Chrome : appli déjà installée (getInstalledRelatedApps) → « Vocab est déjà installé : ouvre-le depuis son icône ».
// - Réglage serveur install_required (claude/supabase-etape94.sql) : install_required_get() lisible avant la connexion
//   ({ on: true | false }, true sans ligne) ; admin_install_required_set(p_on) (dashboard nuagepean, administration de
//   vocab → Notifications → Versions). Dernière valeur gardée sur l'appareil
//   (INST_LS) : à l'ouverture, l'écran suit cette valeur tout de suite, puis la valeur du serveur (relue au retour au
//   premier plan). Script SQL absent (404) ou serveur injoignable : dernière valeur connue, sinon ACTIVÉ.
// - Jamais en local (http, localhost, fichier) ni dans l'artifact. Test local : localStorage vocabfr.install:test = "1".
// - Rien n'est enregistré dans les données du compte (DATA_VERSION inchangé).
const INST_LS = "vocabfr.install:required";
const INST_LS_TEST = "vocabfr.install:test";
const INST_RPC = "install_required_get";
const INST_CHECK_GAP_MS = 60000;

const Installer = (() => {
  let shown = false, gate = null, lang = null, done = false, already = false, showAll = false, lastCheck = 0, mo = null;
  const bip = () => { const e = window.vocabBip; return e && typeof e.prompt === "function" ? e : null; };

  function installed() {
    try {
      if (navigator.standalone === true) return true;
      // Pas de test sur document.referrer : « android-app://… » vient aussi d'un lien touché dans Gmail ou une autre appli.
      return ["standalone", "fullscreen", "minimal-ui"]
        .some(m => window.matchMedia && window.matchMedia("(display-mode: " + m + ")").matches);
    } catch (e) { return false; }
  }
  // Téléphone ou tablette ? En « version pour ordinateur » (réglage par défaut de Chrome sur les grandes tablettes), Android
  // se présente comme un Linux : reconnu à son écran tactile sans aucune souris (un portable Linux tactile a un pavé).
  function mobile() {
    const d = dev();
    if (d.kind !== "desktop") return true;
    try {
      return /X11; Linux/.test(navigator.userAgent || "") && (navigator.maxTouchPoints || 0) > 1 &&
        window.matchMedia("(any-pointer: coarse)").matches && !window.matchMedia("(any-pointer: fine)").matches;
    } catch (e) { return false; }
  }
  // Retour de la connexion unique : le code reçu doit être échangé ici, sinon la connexion casse.
  function returning() { return typeof NuageSSO !== "undefined" && !!NuageSSO.returning; }
  function test() { try { return localStorage.getItem(INST_LS_TEST) === "1"; } catch (e) { return false; } }
  // Téléphone ou tablette, sur le vrai site seulement : https, pas l'ancienne adresse github.io (page de déménagement), pas en local.
  function eligible() {
    if (!mobile() || returning()) return false;
    if (test()) return true;
    const h = location.hostname || "";
    return location.protocol === "https:" && !/github\.io$/.test(h) && !/^(localhost|127\.|\[::1\])/.test(h) && !/claude\.(ai|site)|claudeusercontent/.test(h);
  }
  function cached() { try { const v = localStorage.getItem(INST_LS); return v === "false" ? false : true; } catch (e) { return true; } }
  function store(on) { try { localStorage.setItem(INST_LS, on ? "true" : "false"); } catch (e) {} }

  // --- Textes : langue choisie sur l'écran, sinon celle de l'appli ---
  function L() {
    if (lang) return lang;
    try { if (state && state.settings && ["ko", "fr", "en"].includes(state.settings.uiLang)) return state.settings.uiLang; } catch (e) {}
    return typeof defaultLang === "function" ? defaultLang() : "en";
  }
  function tr(k, vars) {
    let s = (I18N[L()] && I18N[L()][k]) || I18N.fr[k] || k;
    if (vars) for (const x in vars) s = s.split("{" + x + "}").join(String(vars[x]));
    return s;
  }

  // --- Appareil ---
  function dev() {
    const d = typeof deviceInfo === "function" ? deviceInfo() : { os: "", browser: "" };
    const ua = String(navigator.userAgent || "");
    const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|\bLine\/|NAVER\(inapp|DaumApps|; wv\)/i.test(ua);
    let kind = "desktop";
    if (d.os === "iOS" || d.os === "iPadOS") kind = "ios";
    else if (d.os === "Android") kind = "android";
    return { kind, os: d.os, browser: d.browser, inApp, ios: kind === "ios", criosOld: /CriOS|FxiOS|EdgiOS/.test(ua) && !/OS 1[6-9]|OS [2-9]\d/.test(ua) };
  }
  // Étapes pour un appareil : clés inst.<cas>.s1..sN.
  function stepsFor(d) {
    if (d.inApp) return "inapp";
    if (d.kind === "ios") return d.browser === "Safari" ? "ios" : (d.criosOld ? "iosold" : "ioschrome");
    if (d.kind === "android") {
      if (d.browser === "Samsung Internet") return "samsung";
      if (d.browser === "Firefox") return "andfx";
      return "android";
    }
    return "android";   // tablette Android en « version pour ordinateur »
  }
  const ALL = [["android", "inst.dev.android"], ["ios", "inst.dev.ios"]];
  const COUNT = { inapp: 2, ios: 3, ioschrome: 3, iosold: 2, android: 3, samsung: 3, andfx: 3 };

  function e(tag, cls, txt) { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; }
  function stepsList(key) {
    const ol = e("ol", "inst-steps");
    for (let i = 1; i <= (COUNT[key] || 0); i++) { const li = e("li"); li.innerHTML = tr("inst." + key + ".s" + i); ol.appendChild(li); }
    return ol;
  }

  async function doInstall(btn) {
    const ev = bip();
    if (!ev) { render(); return; }
    window.vocabBip = null;            // une seule demande par événement
    btn.disabled = true;
    try {
      ev.prompt();
      const c = ev.userChoice ? await Promise.resolve(ev.userChoice).catch(() => null) : null;
      if (c && c.outcome === "accepted") done = true;
    } catch (x) {}
    render();
  }

  function render() {
    if (!gate) return;
    gate.textContent = "";
    document.documentElement.lang = L();
    const box = e("div", "inst-box");
    // Langues
    const bar = e("div", "inst-langs");
    [["fr", "Français"], ["en", "English"], ["ko", "한국어"]].forEach(([c, n]) => {
      const b = e("button", "inst-lang" + (L() === c ? " on" : ""), n);
      b.type = "button"; b.lang = c;
      b.addEventListener("click", () => { lang = c; render(); });
      bar.appendChild(b);
    });
    box.appendChild(bar);
    const ic = e("img", "inst-icon"); ic.src = "icons/icon-192.png"; ic.alt = ""; ic.width = 88; ic.height = 88;
    box.appendChild(ic);
    const h = e("h1", null, done ? tr("inst.done.title") : tr("inst.title"));
    h.id = "instTitle";
    box.appendChild(h);

    if (done) {
      box.appendChild(e("p", "inst-lead", tr("inst.done.text")));
      box.appendChild(e("p", "inst-hint", tr("inst.done.hint")));
      gate.appendChild(box);
      return;
    }
    box.appendChild(e("p", "inst-lead", tr("inst.text")));
    try { if (typeof AmiLien !== "undefined" && AmiLien.waiting()) box.appendChild(e("p", "inst-ok", "🔗 " + tr("aml.inst"))); } catch (x) {}   // étape 97 : lien d'ami ouvert dans le navigateur
    const d = dev(), ev = bip();
    if (already) box.appendChild(e("p", "inst-ok", tr("inst.already")));
    if (ev && !d.inApp) {
      const b = e("button", "inst-btn", "📲 " + tr("inst.btn"));
      b.type = "button"; b.id = "instBtn";
      b.addEventListener("click", () => doInstall(b));
      box.appendChild(b);
      box.appendChild(e("p", "inst-hint", tr("inst.btnHint")));
    } else {
      const k = stepsFor(d);
      const card = e("div", "inst-card");
      card.appendChild(e("h2", null, tr("inst.how")));
      if (k === "inapp" || k === "iosold") {
        card.appendChild(e("p", "inst-warn", tr("inst." + k + ".text")));
        const cp = e("button", "inst-copy", "🔗 " + tr("inst.copy"));
        cp.type = "button"; cp.id = "instCopy";
        cp.addEventListener("click", async () => {
          let ok = false;
          try { await navigator.clipboard.writeText(location.origin + location.pathname); ok = true; } catch (x) {}
          cp.textContent = ok ? "✅ " + tr("inst.copied") : location.origin + location.pathname;
        });
        card.appendChild(cp);
      }
      card.appendChild(stepsList(k));
      box.appendChild(card);
    }
    // Autres appareils
    const more = e("button", "inst-more", showAll ? tr("inst.lessDev") : tr("inst.moreDev"));
    more.type = "button"; more.id = "instMore";
    more.addEventListener("click", () => { showAll = !showAll; render(); });
    box.appendChild(more);
    if (showAll) {
      ALL.forEach(([k, title]) => {
        const c = e("div", "inst-card inst-other");
        c.appendChild(e("h3", null, tr(title)));
        c.appendChild(stepsList(k));
        box.appendChild(c);
      });
      const pc = e("div", "inst-card inst-other");
      pc.appendChild(e("h3", null, tr("inst.dev.desktop")));
      pc.appendChild(e("div", null, tr("inst.desktop.text", { url: location.host })));
      box.appendChild(pc);
    }
    box.appendChild(e("p", "inst-foot", tr("inst.foot")));
    gate.appendChild(box);
  }

  // --- Le reste de la page : inerte tant que l'écran est là ---
  function lockOthers(on) {
    Array.from(document.body.children).forEach(n => {
      if (n === gate || n.tagName === "SCRIPT") return;
      if (on) { n.setAttribute("inert", ""); n.setAttribute("aria-hidden", "true"); n.dataset.instLock = "1"; }
      else if (n.dataset.instLock) { n.removeAttribute("inert"); n.removeAttribute("aria-hidden"); delete n.dataset.instLock; }
    });
    if (on && !mo && typeof MutationObserver === "function") {
      mo = new MutationObserver(() => { if (shown) lockOthers(true); });
      mo.observe(document.body, { childList: true });
    }
    if (!on && mo) { mo.disconnect(); mo = null; }
  }
  function show() {
    if (shown || installed() || !eligible()) return;
    shown = true;
    gate = e("div", "inst-gate");
    gate.id = "instGate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.setAttribute("aria-labelledby", "instTitle");
    document.body.appendChild(gate);
    document.documentElement.classList.add("inst-on");
    render();
    lockOthers(true);
    related();
  }
  function hide() {
    if (!shown) return;
    shown = false;
    lockOthers(false);
    if (gate) gate.remove();
    gate = null;
    document.documentElement.classList.remove("inst-on");
  }
  // Android Chrome : l'appli est-elle déjà installée sur ce téléphone ? (manifest : related_applications)
  async function related() {
    try {
      if (typeof navigator.getInstalledRelatedApps !== "function") return;
      const list = await navigator.getInstalledRelatedApps();
      if (Array.isArray(list) && list.length && !already) { already = true; if (shown) render(); }
    } catch (e) {}
  }

  // --- Réglage du serveur ---
  function cfg() {
    const c = (window.APP_CONFIG && typeof window.APP_CONFIG === "object") ? window.APP_CONFIG : {};
    const url = String(c.SUPABASE_URL || "").trim().replace(/\/+$/, ""), key = String(c.SUPABASE_ANON_KEY || "").trim();
    return /^https:\/\/\S+$/.test(url) && key.length >= 20 ? { url, key } : null;
  }
  async function check() {
    const c = cfg();
    if (!c || Date.now() - lastCheck < INST_CHECK_GAP_MS) return;
    lastCheck = Date.now();
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const tm = setTimeout(() => { try { if (ctl) ctl.abort(); } catch (x) {} }, 12000);
    try {
      const r = await fetch(c.url + "/rest/v1/rpc/" + INST_RPC, {
        method: "POST", cache: "no-store", signal: ctl ? ctl.signal : undefined,
        headers: { apikey: c.key, "Content-Type": "application/json", Accept: "application/json", "x-app-version": String(typeof APP_VERSION !== "undefined" ? APP_VERSION : "") },
        body: "{}"
      });
      if (!r.ok) return;                                   // script absent (404), refus… : dernière valeur connue
      const j = await r.json();
      apply(!(j && j.on === false));
    } catch (x) { /* hors connexion : dernière valeur connue */ }
    finally { clearTimeout(tm); }
  }
  function apply(on) {
    store(on);
    if (on) show(); else hide();
  }
  function start() {
    if (installed() || !eligible()) return;
    if (cached()) show();
    check();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    window.addEventListener("vocab-bip", () => { if (shown) render(); });
    window.addEventListener("appinstalled", () => { done = true; if (shown) render(); });
    try {
      const mq = window.matchMedia("(display-mode: standalone)");
      if (mq && mq.addEventListener) mq.addEventListener("change", () => { if (installed()) hide(); });
    } catch (x) {}
  }
  return { start, show, hide, installed, eligible, mobile, cached, check, isShown: () => shown };
})();

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => Installer.start());
else Installer.start();
