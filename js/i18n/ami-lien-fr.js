"use strict";

// === I18N : LIEN D'AJOUT D'AMI (ÉTAPE 97) — FRANÇAIS (fr) ===
// Carte « Mon lien d'ajout » (écran Amis, À propos), QR code, ajouts en attente (js/ami-lien.js, clés al.*).
Object.assign(I18N.fr, {
  "aml.title": "Mon lien d'ajout",
  "aml.help": "Qui ouvre ce lien ou scanne son QR code devient ton ami tout de suite. Ça marche même sans Internet.",
  "aml.share": "Partager",
  "aml.copy": "Copier le lien",
  "aml.copied": "Lien copié",
  "aml.qr": "QR code",
  "aml.qrTitle": "Scanne pour m'ajouter",
  "aml.qrAlt": "QR code du lien d'ajout de {id}",
  "aml.qrHelp": "L'autre personne ouvre l'appareil photo de son téléphone et vise ce code. Pas besoin d'Internet pour vous deux : l'ajout se fera à la prochaine connexion.",
  "aml.close": "Fermer",
  "aml.shareText": "Ajoute-moi comme ami sur Vocab ({id}) :",
  "aml.notReg": "Ce lien marche déjà. Il sera enregistré en ligne à ta prochaine connexion.",
  "aml.resetPending": "Nouveau lien : les anciens s'arrêteront à ta prochaine connexion.",
  "aml.reset": "Changer de lien",
  "aml.resetAsk": "Un nouveau lien et un nouveau QR code sont créés. Les anciens ne permettront plus d'être ajouté directement (ils enverront seulement une demande d'ami normale). Tes amis actuels restent tes amis.",
  "aml.resetDone": "Nouveau lien créé",
  "aml.resetOff": "Nouveau lien créé : les anciens s'arrêteront à ta prochaine connexion.",
  "aml.pendOff": "En attente de connexion : ajoutés dès que tu auras Internet",
  "aml.pendSending": "Ajout en cours…",
  "aml.pendCancel": "Annuler cet ajout",
  "aml.opened": "Lien de {id} ouvert : ajout en cours…",
  "aml.openedOff": "Lien de {id} gardé : {id} sera ajouté dès que tu auras Internet.",
  "aml.res.accepted": "{id} et toi êtes maintenant amis 🎉",
  "aml.res.already": "Vous êtes déjà amis avec {id}.",
  "aml.res.waiting": "Demande envoyée à {id} : elle sera acceptée toute seule dès que {id} se connectera.",
  "aml.res.sent": "Ce lien a été changé : demande d'ami normale envoyée à {id}.",
  "aml.autoAccepted": "Ajoutés avec ton lien : {ids}",
  "aml.missing": "Le lien d'ajout attend le script SQL de l'étape 97.",
  "aml.inst": "Un lien d'ami a été ouvert : il t'attend dans l'appli. Ouvre Vocab depuis son icône (l'ajout se fera tout seul)."
});
