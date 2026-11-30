"use strict";

// === CORRIGER UNE CARTE SOI-MÊME DEPUIS LE 🚩 (ÉTAPE 91) ===
// Premier choix du menu 🚩 (js/signalements.js) : « Corriger moi-même », au-dessus des motifs de signalement. Il ouvre une
// petite fenêtre avec les champs principaux d'une carte de vocabulaire : mot de la langue apprise (+ « Lecture » d'un mot
// japonais à kanji, étape 90), traductions des langues d'appui, genre (nature) des langues à genre, exemple et ses
// traductions ; lien « Tout modifier » = éditeur complet (openCardEditor). Autres types de cartes : éditeur complet direct.
// Offert seulement si la carte est modifiable (canEditList) et jamais dans l'éditeur complet lui-même (option noFix du 🚩).
// Sans Supabase (mode local) ou sans réseau, la correction marche quand même (le 🚩 n'offre alors que « Corriger moi-même »).
// Enregistrement = circuit de modification de carte habituel : state + commit() (synchro, horodatage de la fusion étape 78
// par Storage.onBeforeSave, garde-fous étape 77), ClAuto.snap / afterEdit (case changée à la main = case de l'utilisateur,
// jamais réécrite par Claude), marques « auto » d'origine retirées des cases changées, Lecture.editor (étape 90).
// Dictionnaire commun : la correction ne change QUE la carte. Carte reliée à un sens : les cases changées deviennent
// « version perso » (own) SANS rien envoyer au commun (pas de Dict.changed). Case « Prévenir les modérateurs » (carte reliée
// au commun ou d'une liste partagée, mode Supabase) : UN signalement (Sgl.send) fait avec la carte D'AVANT la correction
// (motif déduit des cases changées : traduction > genre > exemple > autre ; contexte du 🚩 d'origine).
// La carte corrigée sert tout de suite dans la série en cours (refresh : questions des jeux pas encore répondues refaites,
// réponse écrite / dictée déjà tapée rejugée). « Annuler » pendant CRC_UNDO_MS remet la carte d'avant (si rien d'autre ne
// l'a changée entre-temps). Rien de nouveau dans les données du compte ; rien sur l'appareil.
// Textes : js/i18n/corriger-<langue>.js (clés crc.*). Styles : css/app-9.css (.crc-*).
const CRC_UNDO_MS = 8000;

const CorrCarte = (() => {
  let undoFn = null, undoTimer = null;

  const live = c => (c && c.id ? state.cards.find(x => x.id === c.id) || null : null);
  // Carte que l'utilisateur peut corriger lui-même.
  function can(c) {
    const x = live(c);
    return !!x && canEditList(x.listId) && typeof openCardEditor === "function";
  }
  // Case « Prévenir les modérateurs » : carte reliée au commun ou d'une liste partagée, signalement possible.
  function warnKind(c) {
    if (typeof Sgl === "undefined" || !Sgl.usable()) return "";
    if (isVocab(c) && c.senseId) return "dict";
    return isSharedList(getList(c.listId)) ? "shared" : "";
  }

  // --- Série en cours : la carte corrigée sert tout de suite ---
  function fixGameItem(it, c) {
    if (!it || typeof it !== "object") return it;
    if (Array.isArray(it.choices)) {                                   // QCM, Course 60 s (Mix compris)
      if (it.pick != null || it.left) return it;                       // déjà répondu : rien ne change
      if (it.id === c.id && typeof mcqItem === "function") {
        const n = mcqItem({ id: it.id, lang: it.lang, dir: it.dir });
        if (n) { ["spoken", "aud"].forEach(k => { if (k in it) n[k] = it[k]; }); return n; }
      }
      it.choices.forEach(ch => { if (ch.id === c.id) { const v = term(c, it.code).trim(); if (v) ch.text = v; } });   // piège : nouveau texte
      return it;
    }
    if (Array.isArray(it.tiles)) {                                     // Remettre en ordre
      if (it.id !== c.id || (it.placed && it.placed.length) || it.checked != null || typeof orderItem !== "function") return it;
      const n = orderItem({ id: it.id, lang: it.lang, dir: it.dir }, it.kind === "sent" ? "sents" : "words");
      return n || it;
    }
    return it;
  }
  function refresh(c) {
    try {
      if (typeof rv === "undefined" || !rv || rv.phase !== "run" || !rv.s) return;
      const s = rv.s, g = s.game;
      if (g && Array.isArray(g.items)) g.items = g.items.map((it, i) => (i < (g.idx || 0) ? it : fixGameItem(it, c)));
      if (g && g.cur) g.cur = fixGameItem(g.cur, c);
      if (s.mix && s.mix.cur && s.mix.cur.g) s.mix.cur.g = fixGameItem(s.mix.cur.g, c);
      const item = s.queue && s.queue[0];
      if (!item || item.id !== c.id) return;
      if (s.w && s.w.res && typeof wrCheck === "function" && typeof wrAlts === "function") {   // Écrit : réponse déjà tapée rejugée
        const conf = s.w.res.conf;
        s.w.res = wrCheck(s.w.typed, wrAlts(c, item.dir));
        if (conf) s.w.res.conf = conf;
      }
      if (s.d && s.d.res && typeof lisCurrent === "function") {        // Dictée
        const cur = lisCurrent(s, item);
        if (cur && cur.c.id === c.id) s.d.res = wrCheck(s.d.typed, cur.it.alts);
      }
    } catch (e) {}
  }

  // --- « Annuler » ---
  function hideUndo() { clearTimeout(undoTimer); undoTimer = null; undoFn = null; const b = $("#crcUndo"); if (b) b.classList.remove("show"); }
  function showUndo(msg, fn) {
    let b = $("#crcUndo");
    if (!b) {
      b = el("div", "undo-bar crc-undo");
      b.id = "crcUndo";
      b.setAttribute("role", "status");
      b.append(el("span"), el("button"));
      b.lastChild.type = "button";
      document.body.appendChild(b);
    }
    b.firstChild.textContent = msg;
    b.lastChild.textContent = t("pv.undo");
    undoFn = fn;
    b.lastChild.onclick = () => { const f = undoFn; hideUndo(); if (f) { try { f(); } catch (e) {} } };
    b.classList.add("show");
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideUndo, CRC_UNDO_MS);
  }
  // Remet la carte d'avant, seulement si elle n'a pas changé depuis la correction (même compte, même état).
  function restorer(c, beforeJson, afterJson) {
    const st = state, who = Storage.getUser();
    return () => {
      const x = live(c);
      if (state !== st || Storage.getUser() !== who || !x || JSON.stringify(x) !== afterJson) { toast(t("crc.gone")); return; }
      let o = null;
      try { o = JSON.parse(beforeJson); } catch (e) {}
      if (!o) return;
      Object.keys(x).forEach(k => { delete x[k]; });
      Object.assign(x, o);
      refresh(x);
      commit();
      toast(t("pv.undone"));
    };
  }

  // --- Signalement en plus (case « Prévenir les modérateurs ») ---
  function reasonOf(changed, kind) {
    if (changed.some(f => isLang(f))) return "translation";
    if (changed.some(f => isPosField(f))) return "gender";
    if (changed.some(f => f === "example" || isExTrField(f))) return "example";
    return kind === "dict" ? "" : "other";   // la lecture (étape 90) n'est pas dans le dictionnaire commun
  }
  function warn(old, changed, kind, ctx) {
    const r = reasonOf(changed, kind);
    if (!r || typeof Sgl === "undefined") return;
    // Carte du commun dont la case corrigée était déjà une version perso : l'erreur n'est pas celle du dictionnaire, rien
    // n'est envoyé (sinon le signalement partirait comme « carte personnelle », pour Claude).
    if (kind === "dict" && !Sgl.payload(old, r, "card").sense) return;
    Sgl.send(old, r, ["card", "review", "game"].includes(ctx) ? ctx : "card");
  }

  // --- Éditeur complet (« Tout modifier », autres types de cartes) : la série suit après la fermeture ---
  function full(c) {
    const x = live(c);
    if (!x) return;
    const before = JSON.stringify(x);
    const had = new Set(document.querySelectorAll(".modal-bg"));
    openCardEditor(x.id);
    const mine = [...document.querySelectorAll(".modal-bg")].find(n => !had.has(n));
    if (!mine) return;
    const obs = new MutationObserver(() => {
      if (mine.isConnected) return;
      obs.disconnect();
      const y = live(x);
      if (y && JSON.stringify(y) !== before) { refresh(y); renderScreen(); }
    });
    obs.observe(document.body, { childList: true });
  }

  // --- La fenêtre ---
  function open(card, ctx) {
    const c = live(card);
    if (!c || !can(c)) return;
    if (typeof Shared !== "undefined" && Shared.clearFlag) Shared.clearFlag(c.id);   // marque « modifiée par … » vue (étape 30)
    if (!isVocab(c)) { full(c); return; }
    const lg = cardLangs(c), codes = [lg.target].concat(lg.support);
    const wrap = el("div", "crc-box");
    wrap.appendChild(el("p", "hint crc-help", t("crc.help")));
    const l = getList(c.listId);
    if (isSharedList(l)) wrap.appendChild(el("p", "hint crc-shared", t("crc.sharedNote")));
    const rdEd = typeof Lecture !== "undefined" ? Lecture.editor(c) : null;   // étape 90 : « Lecture » sous un mot japonais
    const inputs = {}, posSels = {}, exTrs = {};
    codes.forEach((code, i) => {
      const inp = textInput(term(c, code), langSample(code), code);
      inp.classList.add("crc-in");
      inputs[code] = inp;
      let row = inp;
      if (LANGUAGES[code] && LANGUAGES[code].gender) {                 // genre des noms (étape 60) = nature dans cette langue
        const ps = el("select", "input crc-pos");
        ps.setAttribute("aria-label", t("crc.gender", { lang: langName(code) }));
        const o0 = el("option", null, t("pos.label") + " —"); o0.value = ""; ps.appendChild(o0);
        const cur = (c.pos && c.pos[code]) || "", list = posCodesFor(code);
        if (cur && !list.includes(cur)) list.push(cur);
        list.forEach(pc => { const o = el("option", null, posLabel(pc, code) + (POS_CODES.includes(pc) ? " — " + t("pos." + pc) : "")); o.value = pc; ps.appendChild(o); });
        ps.value = cur;
        posSels[code] = ps;
        row = el("div", "term-row");
        row.append(inp, ps);
      }
      wrap.appendChild(formField(langName(code), row, i === 0));
      if (rdEd) rdEd.row(wrap, code, inp);
    });
    const ex = exEntry(c, lg.target);
    const exIn = el("textarea", "input crc-ex");
    exIn.value = ex ? ex.text : ""; exIn.lang = lg.target; exIn.rows = 2;
    wrap.appendChild(formField(t("card.exampleIn", { lang: langName(lg.target) }), exIn));
    lg.support.forEach(code => {
      const inp = textInput(ex ? String(ex.tr[code] || "") : "", "", code);
      exTrs[code] = inp;
      wrap.appendChild(formField(t("card.exampleTr", { lang: langName(code) }), inp));
    });
    const kind = warnKind(c);
    let cb = null;
    if (kind) {
      const lab = el("label", "crc-warn");
      cb = el("input"); cb.type = "checkbox"; cb.checked = true;
      lab.append(cb, el("span", null, t("crc.warn")));
      wrap.appendChild(lab);
      wrap.appendChild(el("div", "hint crc-warn-hint", t(kind === "dict" ? "crc.warnDict" : "crc.warnShared")));
    }
    let close = null;
    const allBtn = el("button", "link-btn crc-all", t("crc.all"));
    allBtn.type = "button";
    allBtn.addEventListener("click", () => {
      const r = save(true);
      if (r === false) return;
      if (close) close();
      full(c);
    });
    wrap.appendChild(allBtn);

    // Enregistre. quiet : depuis « Tout modifier » (aucun message si rien n'a changé). false = fenêtre gardée.
    function save(quiet) {
      const x = live(c);
      if (!x) return true;
      const vals = {};
      codes.forEach(code => { vals[code] = inputs[code].value.trim(); });
      if (!vals[lg.target]) { toast(t("card.targetRequired", { lang: langName(lg.target) })); return false; }
      if (!lg.support.some(code => vals[code])) { toast(t("card.supportRequired", { langs: lg.support.map(z => langName(z)).join(", ") })); return false; }
      if (rdEd && !rdEd.check()) return false;
      const beforeJson = JSON.stringify(x), old = JSON.parse(beforeJson);
      const clBefore = ClAuto.snap(x);
      const dictBefore = isVocab(x) && x.senseId ? dictCardVals(x) : null;
      const rdBefore = {};
      codes.forEach(code => { if (isReadField("rd:" + code)) rdBefore[code] = fieldVal(x, "rd:" + code); });
      const changed = [];
      x.terms = Object.assign({}, x.terms);
      codes.forEach(code => {
        if (vals[code] === term(x, code).trim()) return;
        if (vals[code]) x.terms[code] = vals[code]; else delete x.terms[code];
        changed.push(code);
      });
      Object.keys(posSels).forEach(code => {
        const v = posSels[code].value, cur = (x.pos && x.pos[code]) || "";
        if (v === cur) return;
        setFieldVal(x, "pos:" + code, v);
        changed.push("pos:" + code);
      });
      const exV = exIn.value.trim();
      if (exV !== exText(x, lg.target).trim()) { setFieldVal(x, "example", exV, lg); changed.push("example"); }
      lg.support.forEach(code => {
        const v = exTrs[code].value.trim();
        if (v === exTr(x, lg.target, code).trim()) return;
        setFieldVal(x, exTrField(code), v, lg);
        changed.push(exTrField(code));
      });
      if (rdEd) rdEd.apply(x);                                         // étape 90 : lecture (retirée si le mot n'a plus de kanji)
      codes.forEach(code => { if (code in rdBefore && fieldVal(x, "rd:" + code) !== rdBefore[code]) changed.push("rd:" + code); });
      if (!changed.length) {
        if (JSON.stringify(x) !== beforeJson) { Object.keys(x).forEach(k => { delete x[k]; }); Object.assign(x, old); }
        if (!quiet) toast(t("crc.same"));
        return true;
      }
      // Case changée à la main : plus « générée, non validée » (marques d'origine) ni « case de Claude » (étape 73).
      x.auto = arr(x.auto).filter(a => !((a.startsWith("terms.") && changed.includes(a.slice(6))) || (a === "example" && changed.includes("example"))
        || (a.startsWith("extr.") && changed.includes(exTrField(a.slice(5)))) || (a.startsWith("pos.") && changed.includes("pos:" + a.slice(4)))));
      ClAuto.afterEdit(x, clBefore);
      if (dictBefore) {                                                // commun : cases changées = version perso, rien n'est envoyé
        const now = dictCardVals(x), own = new Set(arr(x.own));
        new Set(Object.keys(now).concat(Object.keys(dictBefore))).forEach(k => { if (dictKeyOk(k) && (now[k] || "") !== (dictBefore[k] || "")) own.add(k); });
        dictSetOwn(x, own);
      }
      if (changed.includes("example") && typeof Hard !== "undefined" && Hard.markRepaired) { try { Hard.markRepaired(x); } catch (e) {} }   // étape 57
      refresh(x);
      commit();
      if (typeof AutoMaj !== "undefined" && AutoMaj.kick && changed.some(f => f.startsWith("rd:"))) { try { AutoMaj.kick("fix"); } catch (e) {} }   // lecture vidée : redemandée
      showUndo(t("crc.done"), restorer(x, beforeJson, JSON.stringify(x)));
      if (cb && cb.checked) warn(old, changed, kind, ctx);
      return true;
    }
    close = openModal("✏️ " + t("crc.title"), wrap, [{ label: t("cancel") }, { label: t("save"), kind: "primary", onClick: () => save(false) }]);
    setTimeout(() => { try { inputs[lg.target].focus(); } catch (e) {} }, 60);
  }

  // Bouton du menu 🚩 (premier choix). onPick : fermer le menu avant d'ouvrir la fenêtre.
  function menuButton(c, ctx, onPick) {
    const b = el("button", "sgl-reason crc-fix");
    b.type = "button";
    b.append(el("span", "sgl-ri", "✏️"), el("span", "sgl-rt", t("crc.fix")));
    b.addEventListener("click", () => { if (onPick) onPick(); open(c, ctx); });
    return b;
  }

  return { can, open, full, refresh, menuButton, warnKind, undoing: () => !!undoFn };
})();
