"use strict";

// === COPIER LES PROPOSITIONS (ÉTAPE 73) ===
// Bouton « 📋 Copier » : met dans le presse-papiers le texte de propositions, une par ligne, pour les coller dans une
// conversation avec Claude. Format : « mot | champ | valeur actuelle → valeur proposée | liste » (— pour une case vide).
// - « À valider » (js/screens/a-valider.js) : choix « Tout (N) » (lignes des filtres en cours) ou « Sélection (N) ».
// Textes : clés cpy.* (js/i18n/simple-<langue>.js). Styles : .cpy-* (css/app-8.css).
const CPY_SEP = " | ";

// Copie un texte ; repli pour les navigateurs sans presse-papiers (champ caché + execCommand).
function cpyWrite(text) {
  const ok = () => toast(t("cpy.done", { n: String(text).split("\n").filter(Boolean).length }));
  const legacy = () => {
    try {
      const ta = el("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; ta.style.top = "0";
      document.body.appendChild(ta); ta.select();
      const r = document.execCommand("copy");
      ta.remove();
      if (r) ok(); else toast(t("cpy.fail"));
    } catch (e) { toast(t("cpy.fail")); }
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, legacy); return; }
  } catch (e) { /* repli */ }
  legacy();
}
// Petit bouton « 📋 Copier ».
function cpyBtn(onClick, cls) {
  const b = el("button", "btn cpy-btn" + (cls ? " " + cls : ""), "📋 " + t("cpy.btn"));
  b.type = "button";
  b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); onClick(); });
  return b;
}
// Fenêtre « Copier » : Tout (N) ou Sélection (N). all / sel : fonctions qui renvoient les lignes.
function cpyChoose(allN, selN, all, sel) {
  if (!selN) { cpyWrite(all().join("\n")); return; }
  const wrap = el("div", "cpy-pick");
  wrap.appendChild(el("p", "muted", t("cpy.help")));
  let close = () => {};
  const go = f => { close(); cpyWrite(f().join("\n")); };
  const bA = el("button", "btn", t("cpy.all", { n: allN })); bA.type = "button"; bA.addEventListener("click", () => go(all));
  const bS = el("button", "btn primary", t("cpy.sel", { n: selN })); bS.type = "button"; bS.addEventListener("click", () => go(sel));
  wrap.append(bA, bS);
  close = openModal(t("cpy.title"), wrap, [{ label: t("cancel") }]);
}
const cpyVal = v => { const x = String(v == null ? "" : v).replace(/\s+/g, " ").trim(); return x || "—"; };

// --- « À valider » ---
function cpyPendingLine(p, cards) {
  const l = getList(p.field === "new" ? p.listId : ((cards.get(p.cardId) || {}).listId));
  const list = l ? l.name : "";
  if (p.field === "new") {
    const d = p.cards[0], c = draftCard(d, p.listId), lg = listLangs(p.listId);
    const word = d.type === "vocab" ? term(c, lg.target) : cardTitle(c);
    const what = d.type === "vocab" ? supportText(c, lg) : cardSubtitle(c);
    return [cpyVal(word), t("pv.type.newcard") + (p.cards.length > 1 ? " (" + t("pv.newN", { n: p.cards.length }) + ")" : ""), "— → " + cpyVal(what), list].join(CPY_SEP);
  }
  const c = cards.get(p.cardId);
  const word = c ? (isVocab(c) ? targetTerm(c, cardLangs(c)) : cardTitle(c)) : "";
  if (p.field === "dup") return [cpyVal(word), t("pv.field.dup"), "→ " + t("pv.dupAction"), list].join(CPY_SEP);
  const pos = isPosField(p.field), lng = pos ? p.field.slice(4) : "";
  const v = x => pos ? pvPosText(x, lng) : x;
  return [cpyVal(word), pvFieldLabel(p.field), cpyVal(v(p.oldValue)) + " → " + cpyVal(v(p.newValue)), list].join(CPY_SEP)
    + (p.reason ? CPY_SEP + p.reason : "");
}
function cpyPendingBtn(vis) {
  return cpyBtn(() => {
    const cards = new Map(state.cards.map(c => [c.id, c]));
    const sel = vis.filter(p => pv.sel.has(p.id));
    cpyChoose(vis.length, sel.length, () => vis.map(p => cpyPendingLine(p, cards)), () => sel.map(p => cpyPendingLine(p, cards)));
  });
}

