"use strict";

// === NOUVELLES CARTES PAR PALIERS (ÉTAPE 93) ===
// Réglage settings.newCap (Réglages → Réviser) : nombre de cartes « en cours d'apprentissage » à la fois, par langue
// étudiée. 0 = désactivé (toutes les nouvelles cartes arrivent tout de suite, comme avant). Choix : NEWCAP_CHOICES.
//  - Carte en cours (par langue) : déjà vue (Leitner.hasProgress), pas encore « Acquis » (catégorie ≠ known), pas en pause.
//  - Nouvelle carte (jamais vue dans cette langue) : elle n'entre en révision « à réviser » que s'il reste de la place :
//    place(L) = newCap − cartes en cours dans L. Quand une carte passe en « Acquis », une place se libère.
//  - Les nouvelles cartes entrent dans l'ordre des cartes (les plus anciennes d'abord), en prenant celles du périmètre
//    choisi (liste, dossier, étiquette…) : la place est commune à toute la langue, le choix des cartes suit la session.
//  - Seulement quand la session prend les cartes « à réviser » (même règle que js/screens/reviser.js, sessionLangs) :
//    « tout le périmètre », Mots difficiles, « le / la ? » et l'oreille et la bouche ne sont pas limités.
//  - Les compteurs « à réviser » (listes, choix de langue) comptent les nouvelles cartes jusqu'à la place libre seulement.
// Aucune donnée en plus : seul le réglage est enregistré (synchronisé avec les autres réglages).
const NEWCAP_CHOICES = [0, 10, 20, 30, 50, 100, 200];
const NEWCAP_MAX = 1000;

const NewCap = (() => {
  let cacheAt = 0, cache = null;          // cartes en cours / en attente par langue, recalculées au plus toutes les 0,8 s
  const adm = new Map();                  // nouvelles cartes admises par périmètre de session : clé → { at, set }
  let building = false;
  let gen = 0, wrapped = false;           // génération des données : +1 à chaque commit() (caches recalculés tout de suite)
  function hook() {
    if (wrapped || typeof commit !== "function") return;
    wrapped = true;
    const c0 = commit;
    commit = function () { gen++; return c0.apply(this, arguments); };   // eslint-disable-line no-global-assign
  }

  function max() { return clampInt(state.settings && state.settings.newCap, 0, NEWCAP_MAX, 0); }
  function on() { return max() > 0; }
  function fresh(c, L) { return !Leitner.hasProgress(c, L); }

  // { inProg: { L: n }, waiting: { L: n } } sur toutes les cartes (vues par langue, cartes utilisables seulement).
  function counts() {
    hook();
    const now = Date.now();
    if (cache && cache.gen === gen && now - cacheAt < 800) return cache;
    // (les cartes en pause, js/difficiles.js, ne comptent ni en cours ni en attente)
    const inProg = {}, waiting = {};
    Leitner.units(state.cards).forEach(u => {
      const L = u.unitLang;
      try { if (typeof Hard !== "undefined" && Hard.isPaused(u, L)) return; } catch (e) { /* rien */ }   // mot en pause : ne compte pas
      if (fresh(u, L)) { waiting[L] = (waiting[L] || 0) + 1; return; }
      if (Leitner.category(u, L) !== "known") inProg[L] = (inProg[L] || 0) + 1;
    });
    cache = { inProg, waiting, gen };
    cacheAt = now;
    return cache;
  }
  function room(L) { return on() ? Math.max(0, max() - (counts().inProg[L] || 0)) : Infinity; }

  // Session (js/screens/reviser.js, sessionLangs) : la nouvelle carte c peut-elle être posée dans L ?
  // Les cartes admises sont calculées une fois par périmètre (cfg + étape du filtrage), sans la limite, dans l'ordre
  // des cartes, jusqu'à la place libre de chaque langue.
  function allow(c, L, cfg, stage) {
    if (!on() || building || !fresh(c, L)) return true;
    hook();
    const key = gen + "|" + (stage || "") + "|" + JSON.stringify(cfg);
    const now = Date.now();
    let e = adm.get(key);
    if (!e || now - e.at > 1500) {
      const set = new Set(), left = {};
      building = true;
      try {
        const lgs = langsByList();
        sessionPool(cfg, stage).forEach(x => {
          sessionLangs(x, cfg, now, lgs.get(x.listId), stage).forEach(M => {
            if (!fresh(x, M)) return;
            if (!(M in left)) left[M] = room(M);
            if (left[M] > 0) { left[M]--; set.add(x.id + "|" + M); }
          });
        });
      } finally { building = false; }
      if (adm.size > 30) adm.clear();
      e = { at: now, set };
      adm.set(key, e);
    }
    return e.set.has(c.id + "|" + L);
  }

  // Compteur « à réviser » : unités (carte, langue) à réviser, nouvelles cartes limitées à la place libre de chaque langue.
  // units = [{ c, L }] déjà à réviser. Renvoie { total, byLang }.
  function capDue(units) {
    const byLang = {}, fr = {};
    units.forEach(({ c, L }) => {
      if (on() && fresh(c, L)) fr[L] = (fr[L] || 0) + 1;
      else byLang[L] = (byLang[L] || 0) + 1;
    });
    Object.keys(fr).forEach(L => { byLang[L] = (byLang[L] || 0) + Math.min(fr[L], room(L)); });
    let total = 0;
    Object.keys(byLang).forEach(L => { total += byLang[L]; });
    return { total, byLang };
  }

  // Ordre de priorité d'une session (demande de Jules, étape 93) : toujours les mots déjà vus avant les nouveaux.
  //  1. mots EN RETARD (à réviser depuis avant aujourd'hui) : boîte la plus avancée d'abord, puis le plus en retard ;
  //  2. mots à revoir aujourd'hui : boîte la plus avancée d'abord ;
  //  3. nouvelles cartes, dans l'ordre des cartes (les plus anciennes d'abord).
  // Hasard seulement entre cartes de même rang. langsOf(c) = langues possibles de la carte dans la session.
  // Renvoie [{ c, L, kind: "late" | "due" | "new" }] dans l'ordre.
  function kindOf(c, L, today) {
    if (fresh(c, L)) return { kind: "new", r: 0, box: 0, late: 0 };
    const P = Leitner.prog(c, L), due = num(P.dueAt, 0), box = num(P.box, 0);
    if (due < today) return { kind: "late", r: 2, box, late: Math.floor((today - Leitner.dayStart(due)) / 86400000) };
    return { kind: "due", r: 1, box, late: 0 };
  }
  function order(cards, langsOf) {
    const today = Leitner.dayStart(Date.now());
    const out = [];
    cards.forEach((c, i) => {
      const ls = langsOf(c);
      if (!ls.length) return;
      let best = null;
      shuffle(ls.slice()).forEach(L => {
        const k = kindOf(c, L, today);
        if (!best || k.r > best.r || (k.r === best.r && (k.box > best.box || (k.box === best.box && k.late > best.late)))) best = Object.assign({ L }, k);
      });
      out.push({ c, L: best.L, kind: best.kind, r: best.r, box: best.box, late: best.late, i, rnd: Math.random() });
    });
    out.sort((a, b) => b.r - a.r || (a.r ? (b.box - a.box || b.late - a.late || a.rnd - b.rnd) : a.i - b.i));
    return out;
  }
  // Nombre de mots en retard / à revoir / nouveaux d'une liste ordonnée (écran Réviser).
  function tally(ordered) {
    const n = { late: 0, due: 0, new: 0 };
    ordered.forEach(x => { n[x.kind]++; });
    return n;
  }

  // Réglages → Réviser : choix du nombre + état par langue (« 43 en cours · 857 en attente »).
  function renderSetting() {
    const sel = $("#setNewCap");
    if (!sel) return;
    if (!sel.options.length) {
      NEWCAP_CHOICES.forEach(n => {
        const o = document.createElement("option");
        o.value = String(n);
        sel.appendChild(o);
      });
      sel.addEventListener("change", () => {
        const v = clampInt(sel.value, 0, NEWCAP_MAX, 0);
        if (v === max()) return;
        state.settings.newCap = v;
        cache = null; adm.clear();
        commit();
        toast(t("nc.saved"));
      });
    }
    Array.from(sel.options).forEach(o => { const n = Number(o.value); o.textContent = n ? t("nc.opt", { n }) : t("nc.off"); });
    const cur = max();
    if (!NEWCAP_CHOICES.includes(cur)) {   // valeur venue d'ailleurs : ajoutée à la liste
      const o = document.createElement("option");
      o.value = String(cur); o.textContent = t("nc.opt", { n: cur });
      sel.appendChild(o);
    }
    sel.value = String(cur);
    const st = $("#newCapState");
    if (!st) return;
    st.textContent = "";
    if (!cur) { st.textContent = t("nc.hintOff"); return; }
    const k = counts(), langs = LANG_CODES.filter(L => (k.inProg[L] || 0) + (k.waiting[L] || 0) > 0);
    if (!langs.length) { st.textContent = t("nc.hintOn", { n: cur }); return; }
    st.appendChild(el("div", "", t("nc.hintOn", { n: cur })));
    langs.forEach(L => st.appendChild(el("div", "nc-line",
      t("nc.state", { lang: langName(L), n: k.inProg[L] || 0, max: cur, w: k.waiting[L] || 0 }))));
  }

  return { max, on, fresh, counts, room, allow, capDue, order, tally, renderSetting };
})();
