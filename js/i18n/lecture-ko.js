"use strict";

// === I18N : LECTURE DES KANJI EN JAPONAIS (ÉTAPE 90) — 한국어 (ko) ===
// Case « Lecture » de l'éditeur de carte, ligne « Lecture : » après une réponse écrite, nom du champ dans « À valider »
// (js/lecture.js, clés lec.*). Chargé après lots-ko.js.
Object.assign(I18N.ko, {
  "lec.label": "읽는 법 (히라가나)",
  "lec.ph": "いく",
  "lec.hint": "단어 위에 작게 표시돼요. 비워 두면 Claude가 채워요.",
  "lec.badKana": "읽는 법은 히라가나(또는 가타카나)로만 적어 주세요. 한자나 알파벳은 안 돼요.",
  "lec.line": "읽는 법:",
  "lec.field": "읽는 법 — {lang}"
});
