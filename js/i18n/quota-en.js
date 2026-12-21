"use strict";

// === I18N : LIMITES CLAUDE PAR PERSONNE (ÉTAPE 102) — ANGLAIS (en) ===
// Ligne sous une demande « En attente » quand la limite de demandes à Claude est atteinte (js/quota-claude.js).
Object.assign(I18N.en, {
  "qc.held": "{p} limit reached: the request will go out on its own on {d}.",
  "qc.heldNoDate": "{p} limit reached: the request will go out as soon as your credits are back.",
  "qc.p.jour": "Daily", "qc.p.semaine": "Weekly", "qc.p.mois": "Monthly",
  "qc.manage": "Manage"
});
