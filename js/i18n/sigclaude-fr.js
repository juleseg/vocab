"use strict";

// === I18N : CLAUDE PROPOSE UNE CORRECTION POUR CHAQUE SIGNALEMENT (ÉTAPE 85) — FRANÇAIS (fr) ===
// Clés sgc.* (propriétaire d'une carte personnelle, js/signalements-claude.js ; sgc.meta et queue.kind.report : type de
// demande « report » de la file d'attente), asg.ai.* (propositions et « Appliquer » de l'écran Signalements, interrupteur
// de Administration → Demandes à Claude : js/screens/admin-signalements.js). Fichier à part, chargé après signal-fr.js.
Object.assign(I18N.fr, {
  "sgc.reason": "Correction proposée par Claude après ton signalement",
  "sgc.got1": "Claude propose une correction pour ta carte signalée",
  "sgc.gotN": "Claude propose {n} corrections pour tes cartes signalées",
  "sgc.meta": "{n} signalements",
  "queue.kind.report": "Signalements"
});
