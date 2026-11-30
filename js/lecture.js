"use strict";

// === LECTURE DES KANJI EN JAPONAIS (ÉTAPE 90) ===
// Idée d'un utilisateur. Une carte de vocabulaire dont le mot japonais (langue apprise OU langue d'appui) contient au
// moins un kanji porte une « lecture » en hiragana : 行く → いく. Un mot sans kanji n'a pas de lecture.
//
// DONNÉES (DATA_VERSION 10, js/storage.js : normReading) : champ facultatif de la carte de vocabulaire
//   c.reading = { ja: { w: "行く", r: "いく" } }     w = le mot pour lequel la lecture a été donnée, r = la lecture.
// La lecture ne vaut que pour CE mot : si le mot change par n'importe quel chemin (éditeur, dictionnaire commun, lot,
// import, fusion), w ne correspond plus et la lecture est ignorée partout (Lecture.get renvoie ""), sans rien effacer ;
// elle est alors redemandée à Claude, ou retapée. Aucune écriture à la main de c.reading : toujours Lecture.set.
// Nom du champ pour les mécanismes communs (fieldVal / setFieldVal, complétion, règle des cases) : "rd:<langue>".
//   isReadField / readField sont dans js/languages.js (lus même si ce fichier manque).
//
// QUI REMPLIT : Claude, comme les autres cases manquantes (js/completion.js : fillFields / checkFields ajoutent "rd:ja",
//   donc la mise à jour automatique de l'étape 80 la demande toute seule, dans le même plafond du jour) ; l'utilisateur,
//   dans l'éditeur de carte. Règle des cases de l'étape 73 inchangée (js/claude-auto.js) : marque « cl:rd:ja » = lecture
//   de Claude, réécrivable par Claude ; sans marque = lecture de l'utilisateur, JAMAIS écrasée.
//   Une lecture de Claude n'est gardée que si elle est écrite en kana et colle au mot (Lecture.clean).
// AFFICHAGE : en petit au-dessus du mot (balise ruby), par Lecture.deco / Lecture.node.
// RÉPONSES : le mot OU sa lecture sont acceptés à l'écrit (行く, いく, 行く[いく]) : Lecture.alts pose a.rd sur les
//   réponses acceptées, Lecture.match compare (js/modes/ecrit.js : wrAlts, wrCheck ; js/modes/dictee.js : lisItem ;
//   js/modes/prononciation.js).
// Rien sur l'appareil, aucun SQL. Le dictionnaire commun ne porte PAS la lecture (étape à part : claude/carte/etape-90.md).
// Au chargement : déclarations seulement. À l'exécution : state, isVocab, term, isLang, splitAlts, cardLangs,
// studyExtraLangs, el, t, toast, textInput, formField, ClAuto.
const LEC_LANGS = ["ja"];          // langues dont les mots ont une lecture
const LEC_MAX = 120;               // longueur max d'une lecture
const LEC_HAN = /\p{Script=Han}/u; // un kanji (々 et 〆 compris)
const LEC_OPEN = "\\[\\uFF3B(\\uFF08\\u3010\\u3014", LEC_CLOSE = "\\]\\uFF3D)\\uFF09\\u3011\\u3015";   // [ ［ ( （ 【 〔

const Lecture = (() => {
  const isKanaCh = ch => {
    const k = ch.codePointAt(0);
    return (k >= 0x3041 && k <= 0x3096) || (k >= 0x309D && k <= 0x309F) || (k >= 0x30A1 && k <= 0x30FA) || (k >= 0x30FC && k <= 0x30FF);
  };
  // Katakana → hiragana (ァ…ヶ), le reste inchangé.
  const hira = s => Array.from(String(s || "")).map(ch => { const k = ch.codePointAt(0); return k >= 0x30A1 && k <= 0x30F6 ? String.fromCodePoint(k - 0x60) : ch; }).join("");
  // Clé de comparaison d'une réponse : largeur unifiée, sans ponctuation ni espaces, katakana = hiragana, sans casse.
  const key = s => hira(String(s == null ? "" : s).normalize("NFKC").replace(/[\p{P}\p{S}\s]/gu, "")).toLowerCase();
  const wordKey = s => String(s == null ? "" : s).normalize("NFC").replace(/\s+/g, " ").trim();
  const tidy = s => String(s == null ? "" : s).normalize("NFC").replace(/\s+/g, " ").trim().slice(0, LEC_MAX);
  const on = L => LEC_LANGS.includes(L);
  const hasKanji = s => LEC_HAN.test(String(s || ""));
  // Mot qui porte déjà sa lecture entre crochets ou parenthèses (« 行く[いく] ») : l'utilisateur la gère lui-même.
  const EMB = new RegExp("[" + LEC_OPEN + "][^" + LEC_CLOSE + "]*[\\u3041-\\u30FF][^" + LEC_CLOSE + "]*[" + LEC_CLOSE + "]");
  const embedded = s => EMB.test(String(s || ""));
  // Texte fait seulement de kana (hiragana, katakana, ー), d'espaces et de séparateurs de formes.
  function validKana(s) {
    const x = String(s || "").normalize("NFKC");
    let n = 0;
    for (const ch of x) {
      if (isKanaCh(ch)) { n++; continue; }
      if (/[\s\/・·,、]/.test(ch)) continue;
      return false;
    }
    return n > 0;
  }
  // La lecture colle-t-elle à UNE forme du mot ? Les kana du mot doivent se retrouver dans la lecture, dans l'ordre ;
  // chaque suite de kanji vaut au moins un kana ; tout le reste (chiffres, lettres, ponctuation, ヶ, ゝ) est libre.
  function fitOne(word, reading) {
    const w = String(word || "").normalize("NFKC"), r = key(reading);
    if (!r || !hasKanji(w)) return false;
    const tk = [];                                             // "+" = au moins un kana, "*" = libre, sinon le kana attendu
    for (const ch of w) {
      const x = LEC_HAN.test(ch) || "ヶヵ".includes(ch) ? "+" : ("ゝゞヽヾ".includes(ch) || !isKanaCh(ch)) ? "*" : hira(ch);
      const p = tk[tk.length - 1];
      if ((x === "+" || x === "*") && (p === "+" || p === "*")) { if (x === "+") tk[tk.length - 1] = "+"; }
      else tk.push(x);
    }
    const re = "^" + tk.map(x => x === "+" ? ".+" : x === "*" ? ".*" : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("");
    try { return new RegExp(re + "$", "u").test(r); } catch (e) { return true; }
  }
  const parts = s => String(s || "").split("/").map(x => x.trim()).filter(Boolean);
  // Chaque forme de la lecture colle à au moins une forme du mot.
  function fits(word, reading) {
    const ws = parts(word).filter(hasKanji), rs = parts(reading);
    return !!ws.length && !!rs.length && rs.every(r => ws.some(w => fitOne(w, r)));
  }

  // Le mot de la carte dans la langue L a-t-il une lecture (kanji, pas déjà entre crochets) ?
  function wants(c, L) {
    if (!c || !on(L) || !isVocab(c)) return false;
    const w = term(c, L);
    return hasKanji(w) && !embedded(w);
  }
  // Lecture en vigueur du mot de la langue L ("" : pas de lecture, mot sans kanji, ou lecture d'un autre mot).
  function get(c, L) {
    if (!wants(c, L)) return "";
    const e = c.reading && c.reading[L];
    return e && typeof e.r === "string" && e.w === wordKey(term(c, L)) ? e.r : "";
  }
  // Écrit (ou retire, v vide) la lecture du mot ACTUEL de la langue L. Ne modifie jamais l'objet c.reading en place.
  function set(c, L, v) {
    if (!c || !on(L)) return;
    const r = tidy(v), w = wordKey(term(c, L));
    const next = Object.assign({}, c.reading && typeof c.reading === "object" ? c.reading : {});
    if (r && w) next[L] = { w, r }; else delete next[L];
    if (Object.keys(next).length) c.reading = next; else delete c.reading;
  }
  // Valeur donnée par Claude pour le champ f ("rd:<langue>") : gardée seulement si le mot a un kanji, si elle est en
  // kana et si elle colle au mot. Sinon "" (refusée).
  function clean(c, f, v) {
    const L = String(f || "").slice(3), r = tidy(v);
    if (!wants(c, L) || !validKana(r) || !fits(term(c, L), r)) return "";
    return r;
  }
  // Champs « lecture » d'une carte pour la complétion : mot avec kanji, ou mot encore vide d'une langue d'appui
  // (Claude donne alors le mot et, s'il a un kanji, sa lecture dans la même réponse).
  function fields(c, lg, noExtra) {
    if (!c || !isVocab(c)) return [];
    lg = lg || cardLangs(c);
    let langs = [lg.target].concat(lg.support);
    if (!noExtra && !lg.study) { try { langs = langs.concat(studyExtraLangs(c.listId)); } catch (e) {} }
    const out = [];
    langs.forEach(L => {
      if (!on(L) || out.includes("rd:" + L)) return;
      if (wants(c, L) || (L !== lg.target && !term(c, L).trim())) out.push("rd:" + L);
    });
    return out;
  }
  // Consigne pour Claude (accès direct, file d'attente, « Préparer pour Claude ») ; rien si aucune langue concernée.
  function promptLines(prefix, codes) {
    const L = arr(codes).filter(on);
    if (!L.length) return [];
    return [prefix + "rd:<code de langue> (" + L.join(", ") + ") : lecture du mot de cette langue (celui de la carte, ou la traduction que tu proposes), " +
      "SEULEMENT si ce mot contient au moins un kanji ; sinon laisse ce champ de côté. Hiragana uniquement, ni kanji ni romaji " +
      "(行く → いく ; 食べ物 → たべもの). Mot avec plusieurs formes séparées par « / » : une lecture par forme, dans le même ordre, séparées par « / »."];
  }

  // Lectures d'UNE forme du mot (« 行く » dans « 行く / 往く »).
  function forAlt(c, L, alt) {
    const r = get(c, L);
    if (!r) return [];
    const ws = parts(term(c, L)), rs = parts(r);
    if (ws.length === rs.length) { const i = ws.findIndex(w => wordKey(w) === wordKey(alt)); return i >= 0 ? [rs[i]] : rs; }
    const ok = rs.filter(x => fitOne(alt, x));
    return ok.length ? ok : rs;
  }
  // Réponses acceptées [{ text, lng }] : pose a.rd = lectures de cette forme (mot avec lecture seulement).
  function alts(c, list) {
    arr(list).forEach(a => { if (a && on(a.lng)) { const r = forAlt(c, a.lng, a.text); if (r.length) a.rd = r; } });
    return list;
  }
  // Réponse tapée = la lecture d'une forme (いく), ou le mot suivi de sa lecture (行く[いく], 行く(いく), 行く いく).
  function match(typed, list) {
    const k = key(typed);
    if (!k) return null;
    for (const a of arr(list)) {
      if (!a || !Array.isArray(a.rd)) continue;
      const w = key(a.text);
      for (const r of a.rd) { const x = key(r); if (x && (k === x || k === w + x)) return a; }
    }
    return null;
  }

  // --- Affichage ---
  function ruby(base, r) {
    const x = el("ruby", "rd");
    x.appendChild(document.createTextNode(base));
    const rt = el("rt", "rd-t", r); rt.lang = "ja";
    x.appendChild(rt);
    return x;
  }
  // Nœud pour le texte « text » (le mot de la carte dans la langue L, ou une de ses formes) : lecture au-dessus.
  function node(c, L, text) {
    const s = String(text == null ? "" : text), r = get(c, L);
    if (!r) return document.createTextNode(s);
    const whole = wordKey(s) === wordKey(term(c, L));
    const ps = s.split("/"), rs = parts(r);
    if (!whole) {                                               // une seule forme du mot
      const one = forAlt(c, L, s.trim());
      const isAlt = parts(term(c, L)).some(w => wordKey(w) === wordKey(s));
      return isAlt && one.length ? ruby(s, one.join(" / ")) : document.createTextNode(s);
    }
    if (ps.length > 1 && ps.length === rs.length) {             // « 行く / 往く » : une lecture par forme
      const f = document.createDocumentFragment();
      ps.forEach((p, i) => {
        if (i) f.appendChild(document.createTextNode(" / "));
        f.appendChild(hasKanji(p) ? ruby(p.trim(), rs[i]) : document.createTextNode(p.trim()));
      });
      return f;
    }
    return ruby(s, r);
  }
  // Élément déjà rempli avec le mot (texte en premier) : le texte est remplacé par le mot surmonté de sa lecture.
  function deco(host, c, L) {
    try {
      if (!host || !get(c, L)) return;
      const tn = Array.from(host.childNodes).find(n => n.nodeType === 3 && n.nodeValue.trim());
      if (!tn) return;
      const n = node(c, L, tn.nodeValue);
      if (n.nodeType !== 3) host.replaceChild(n, tn);
    } catch (e) {}
  }
  // Ligne « Lecture : いく » (résultat d'une réponse écrite), ou null.
  function line(c, L) {
    const r = get(c, L);
    if (!r) return null;
    const d = el("div", "rd-line");
    d.appendChild(el("span", "rd-line-l", t("lec.line")));
    const v = el("span", "rd-line-v", r); v.lang = "ja";
    d.appendChild(v);
    return d;
  }

  // --- Éditeur de carte (js/screens/listes-cartes.js, vocabForm) ---
  // Une case « Lecture » sous le mot japonais, visible seulement quand le mot contient un kanji.
  // Mot changé sans toucher à la lecture : la case se vide (la lecture d'un autre mot ne se garde pas).
  function editor(c) {
    const st = {};   // langue → { inp, word, base (lecture d'origine), baseWord, dirty, val }
    function row(box, code, wordInp) {
      if (!on(code)) return;
      const s = st[code] || (st[code] = { val: c ? get(c, code) : "", dirty: false, base: c ? get(c, code) : "", baseWord: c ? wordKey(term(c, code)) : "" });
      const inp = textInput(s.val, t("lec.ph"), code);
      inp.classList.add("rd-input");
      inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocorrect", "off"); inp.spellcheck = false;
      const byClaude = !!(c && s.base && !s.dirty && typeof ClAuto !== "undefined" && ClAuto.has(c, "rd:" + code));
      const f = formField(t("lec.label"), inp, false, byClaude ? t("card.autoField") : t("lec.hint"));
      f.classList.add("rd-field");
      const show = () => { const w = wordInp.value; f.hidden = !(hasKanji(w) && !embedded(w)); };
      inp.addEventListener("input", () => { s.dirty = true; s.val = inp.value; });
      wordInp.addEventListener("input", () => {
        if (!s.dirty) { s.val = wordKey(wordInp.value) === s.baseWord ? s.base : ""; inp.value = s.val; }
        show();
      });
      s.inp = inp; s.word = wordInp;
      show();
      box.appendChild(f);
    }
    // Avant l'enregistrement : lecture tapée en kana seulement. false = message affiché, fenêtre gardée.
    function check() {
      for (const L of Object.keys(st)) {
        const s = st[L];
        if (!s.inp || !s.word) continue;
        const w = s.word.value, v = s.inp.value.trim();
        if (v && hasKanji(w) && !embedded(w) && !validKana(v)) { toast(t("lec.badKana")); try { s.inp.focus(); } catch (e) {} return false; }
      }
      return true;
    }
    // Après l'écriture des mots dans la carte : lectures des langues affichées dans le formulaire.
    function apply(card) {
      Object.keys(st).forEach(L => {
        const s = st[L];
        if (!s.inp) return;
        set(card, L, wants(card, L) ? s.inp.value.trim() : "");
      });
    }
    return { row, check, apply };
  }

  // --- Copie, import ---
  // Carte copiée : la lecture suit si le mot est le même (elle devient une case de l'utilisateur : pas de marque Claude).
  function copy(src, dst) {
    if (!src || !dst) return;
    LEC_LANGS.forEach(L => { const r = get(src, L); if (r && wordKey(term(dst, L)) === wordKey(term(src, L))) set(dst, L, r); });
  }
  // Import texte : « 行く[いく] » (crochets seulement) → { w: "行く", r: "いく" } ; plusieurs formes : chacune. Sinon null.
  const SPLIT = /^(.*?)\s*[\[［]([^\]］]+)[\]］]$/u;
  function split(text) {
    const ps = parts(text);
    if (!ps.length) return null;
    const ws = [], rs = [];
    for (const p of ps) {
      const m = SPLIT.exec(p);
      if (m && hasKanji(m[1]) && !embedded(m[1]) && validKana(m[2])) { ws.push(m[1].trim()); rs.push(tidy(m[2])); }
      else if (!hasKanji(p)) ws.push(p);
      else return null;
    }
    return rs.length ? { w: ws.join(" / "), r: rs.join(" / ") } : null;
  }
  // Ligne importée : mots « mot[lecture] » des langues à lecture séparés. Renvoie { <langue>: lecture } (peut être vide).
  function splitTerms(terms) {
    const out = {};
    if (!terms || typeof terms !== "object") return out;
    LEC_LANGS.forEach(L => { const x = typeof terms[L] === "string" ? split(terms[L]) : null; if (x) { terms[L] = x.w; out[L] = x.r; } });
    return out;
  }
  // Lectures importées { langue: lecture } posées sur la carte (mot déjà écrit) ; jamais par-dessus une lecture en place.
  function adopt(card, map) {
    if (!card || !map) return;
    Object.keys(map).forEach(L => { if (on(L) && wants(card, L) && !get(card, L)) set(card, L, map[L]); });
  }

  return { on, hasKanji, embedded, validKana, fits, wants, get, set, clean, fields, promptLines, forAlt, alts, match,
    node, deco, line, editor, copy, split, splitTerms, adopt, key };
})();
