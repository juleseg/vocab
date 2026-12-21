"use strict";

// === I18N : RAPPEL RÉGULIER D'ACTIVER LES NOTIFICATIONS (ÉTAPE 74) — FRANÇAIS (fr) ===
// Bandeau de l'Accueil (js/rappel-notifs.js) et carte « Rappel régulier » de Administration → Notifications → « Inviter à
// activer » (js/screens/admin-rappel.js). Clés nrp.* (+ np.al.reminder_set pour le journal). Fichier à part, chargé après
// simple-fr.js. Boutons repris de l'étape 38 : ni.enable, ni.later, ni.ok ; aide « bloquées » : ni.denied.ios / android / desktop.

Object.assign(I18N.fr, {
  "nrp.def": "Active les notifications pour recevoir tes rappels de révision et ne pas perdre ta série.",
  "nrp.denied": "Les notifications sont bloquées pour Vocab sur cet appareil. Pour les réactiver :"
});
