"use strict";

// === I18N : VERSION MINIMALE ACCEPTÉE PAR LE SERVEUR (ÉTAPE 88) — FRANÇAIS (fr) ===
// Écran « Mise à jour nécessaire » (js/version-minimale.js) et carte « Version minimale acceptée » de
// Administration → Notifications → Versions (js/screens/admin-versionmin.js). Chargé après connlocal-fr.js.
// Réutilise : rl.updating, rl.offline, account.logout, cancel, admin.loading.
Object.assign(I18N.fr, {
  "vm.title": "Mise à jour nécessaire",
  "vm.text": "Cette version de l'appli ({v}) est trop ancienne : le serveur demande la version {n} ou plus.",
  "vm.textNoMin": "Cette version de l'appli ({v}) est trop ancienne pour le serveur.",
  "vm.keep": "Tes données restent sur cet appareil : rien n'est supprimé et tu restes connecté. Ce que tu as fait partira après la mise à jour.",
  "vm.reload": "Recharger l'appli",
  "vm.still": "C'est toujours la version {v} : la nouvelle version n'est peut-être pas encore disponible. Réessaie dans quelques minutes.",
  "vm.back": "Version de nouveau acceptée : la synchro reprend.",
  "vm.logoutSure": "Confirmer : se déconnecter"
});
