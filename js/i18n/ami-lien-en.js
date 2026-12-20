"use strict";

// === I18N : LIEN D'AJOUT D'AMI (ÉTAPE 97) — ANGLAIS (en) ===
// Carte « Mon lien d'ajout » (écran Amis, À propos), QR code, ajouts en attente (js/ami-lien.js, clés al.*).
Object.assign(I18N.en, {
  "aml.title": "My friend link",
  "aml.help": "Whoever opens this link or scans its QR code becomes your friend right away. Works even without internet.",
  "aml.share": "Share",
  "aml.copy": "Copy link",
  "aml.copied": "Link copied",
  "aml.qr": "QR code",
  "aml.qrTitle": "Scan to add me",
  "aml.qrAlt": "QR code of {id}'s friend link",
  "aml.qrHelp": "The other person opens their phone camera and points it at this code. Neither of you needs internet: the friend is added at the next connection.",
  "aml.close": "Close",
  "aml.shareText": "Add me as a friend on Vocab ({id}):",
  "aml.notReg": "This link already works. It will be saved online at your next connection.",
  "aml.resetPending": "New link: the old ones will stop working at your next connection.",
  "aml.reset": "Change link",
  "aml.resetAsk": "A new link and QR code are created. The old ones will no longer add you directly (they will only send a normal friend request). Your current friends stay your friends.",
  "aml.resetDone": "New link created",
  "aml.resetOff": "New link created: the old ones will stop at your next connection.",
  "aml.pendOff": "Waiting for a connection: added as soon as you have internet",
  "aml.pendSending": "Adding…",
  "aml.pendCancel": "Cancel this add",
  "aml.opened": "{id}'s link opened: adding…",
  "aml.openedOff": "{id}'s link saved: {id} will be added as soon as you have internet.",
  "aml.res.accepted": "You and {id} are now friends 🎉",
  "aml.res.already": "You are already friends with {id}.",
  "aml.res.waiting": "Request sent to {id}: it will be accepted automatically as soon as {id} goes online.",
  "aml.res.sent": "This link was changed: a normal friend request was sent to {id}.",
  "aml.autoAccepted": "Added with your link: {ids}",
  "aml.missing": "The friend link needs the step 97 SQL script.",
  "aml.inst": "A friend link was opened: it is waiting for you in the app. Open Vocab from its icon (the friend will be added automatically)."
});
