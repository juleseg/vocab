"use strict";

// === I18N : LIMITES CLAUDE PAR PERSONNE (ÉTAPE 102) — FRANÇAIS (fr) ===
// Ligne sous une demande « En attente » quand la limite de demandes à Claude est atteinte (js/quota-claude.js).
Object.assign(I18N.fr, {
  "qc.held": "Limite {p} atteinte : la demande partira le {d}, toute seule.",
  "qc.heldNoDate": "Limite {p} atteinte : la demande partira dès que tes crédits reviennent.",
  "qc.p.jour": "du jour", "qc.p.semaine": "de la semaine", "qc.p.mois": "du mois",
  "qc.manage": "Gérer"
});
