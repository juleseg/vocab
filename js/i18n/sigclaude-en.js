"use strict";

// === I18N : CLAUDE PROPOSE UNE CORRECTION POUR CHAQUE SIGNALEMENT (ÉTAPE 85) — ENGLISH (en) ===
// Clés sgc.* (propriétaire d'une carte personnelle, js/signalements-claude.js ; sgc.meta et queue.kind.report : type de
// demande « report » de la file d'attente), asg.ai.* (propositions et « Appliquer » de l'écran Signalements, interrupteur
// de Administration → Demandes à Claude : js/screens/admin-signalements.js). Fichier à part, chargé après signal-en.js.
Object.assign(I18N.en, {
  "sgc.reason": "Fix suggested by Claude after your report",
  "sgc.got1": "Claude suggests a fix for the card you reported",
  "sgc.gotN": "Claude suggests {n} fixes for the cards you reported",
  "sgc.meta": "{n} reports",
  "queue.kind.report": "Reports"
});
