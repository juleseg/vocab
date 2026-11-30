"use strict";

// === BOUTON « COPIER EN PROMPT » (ÉTAPE 92) ===
// Administration → Idées → détail d'une idée : met dans le presse-papiers un texte prêt à coller dans la conversation de pilotage.
// Réservé à l'administrateur (auth.isAdmin) : jamais affiché à un utilisateur ni à un modérateur. Aucune donnée en plus de celles
// du détail déjà chargé (admin_idea_detail) : pas de SQL. Le texte ne contient ni identifiant technique, ni clé, ni donnée de carte.
// Appelé par aixFillDetail (js/screens/admin-idees.js). Textes de l'écran : clés cpi.* (js/i18n/copieridee-*.js).
// Le texte copié est toujours en français (la conversation de pilotage est en français), quelle que soit la langue de l'appli.

function cpiOne(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }                 // une seule ligne (titre, compte)
function cpiLbl(key, fb) { return (I18N.fr && I18N.fr[key]) || fb; }                                  // libellé français, jamais la langue d'interface
function cpiDate(s) {
  const dt = new Date(s);
  if (!s || isNaN(dt.getTime())) return "—";
  return String(dt.getDate()).padStart(2, "0") + "/" + String(dt.getMonth() + 1).padStart(2, "0") + "/" + dt.getFullYear();
}

// Texte à copier, à partir du détail d'une idée d (titre, catégorie, texte, compte, nombre d'idées, date, état, réponse).
function cpiText(d) {
  const n = Math.max(1, Math.round(num(Number(d.user_ideas), 1)));
  const lines = [
    "IDÉE UTILISATEUR — " + (cpiOne(d.title) || "—"),
    "Catégorie : " + cpiLbl("ix.cat." + d.category, cpiOne(d.category) || "—"),
    "Compte : " + (cpiOne(d.identifiant) || "?") + " (" + n + (n > 1 ? " idées)" : " idée)"),
    "Date : " + cpiDate(d.created_at),
    "État : " + cpiLbl("ix.st." + d.status, cpiOne(d.status) || "—"),
    "Texte : " + (String(d.body || "").trim() || "—")
  ];
  const rep = String(d.admin_reply || "").trim();
  if (rep) lines.push("Réponse : " + rep);
  return lines.join("\n");
}

// Zone de secours : texte affiché dans une zone sélectionnée (iPhone/Safari ou presse-papiers refusé).
function cpiShowFallback(box, text) {
  let ta = box.querySelector(".cpi-ta");
  if (!ta) {
    box.appendChild(el("p", "hint cpi-hint", t("cpi.fallback")));
    ta = el("textarea", "input cpi-ta");
    ta.readOnly = true;
    box.appendChild(ta);
  }
  ta.value = text;
  ta.rows = Math.min(14, Math.max(5, text.split("\n").length + 1));
  ta.focus();
  try { ta.select(); ta.setSelectionRange(0, text.length); } catch (e) {}
}

function cpiDone(box) {
  const ok = box.querySelector(".cpi-ok");
  ok.textContent = t("cpi.done");
  clearTimeout(box._cpiTimer);
  box._cpiTimer = setTimeout(() => { ok.textContent = ""; }, 2200);
}

// Rangée « bouton + message » à placer dans le détail d'une idée. Renvoie null si le compte n'est pas administrateur.
function cpiBox(d) {
  if (!(typeof auth !== "undefined" && auth.isAdmin === true) || !d) return null;
  const box = el("div", "cpi-box");
  const row = el("div", "cpi-row");
  const b = el("button", "btn cpi-btn", "📋 " + t("cpi.btn"));
  b.type = "button";
  const ok = el("span", "cpi-ok");
  ok.setAttribute("role", "status"); ok.setAttribute("aria-live", "polite");
  row.append(b, ok);
  box.appendChild(row);
  b.addEventListener("click", () => {
    const text = cpiText(d);
    // Appel direct dans le geste de l'utilisateur (obligatoire sur iPhone) : pas de await avant.
    let p = null;
    try { if (navigator.clipboard && navigator.clipboard.writeText) p = navigator.clipboard.writeText(text); } catch (e) { p = null; }
    if (!p) { cpiShowFallback(box, text); return; }
    p.then(() => { const ta = box.querySelector(".cpi-ta"); if (ta) { ta.previousSibling.remove(); ta.remove(); } cpiDone(box); },
           () => cpiShowFallback(box, text));
  });
  return box;
}
