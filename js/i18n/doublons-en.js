"use strict";

// === TEXTES : FAUX DOUBLONS DU DICTIONNAIRE (ÉTAPE 63), anglais ===
// Côté utilisateur (dcf.*, js/doublons.js) et administration (adc.*, js/screens/admin-doublons.js) ;
// + dict.act.conflict (historique d'un sens). Chargé après les fichiers principaux.
Object.assign(I18N.en, {
  "dcf.tag": "In the dictionary differently",
  "dcf.note": "This word already exists in the dictionary in another way.",
  "dcf.propose": "Make a suggestion",
  "dcf.proposeAgain": "Edit my suggestion",
  "dcf.pending": "Suggestion sent, waiting for the admin.",
  "dcf.edHint": "📖 This word already has several meanings in the shared dictionary: your card will keep your values and you can make a suggestion.",
  "dcf.added": "This word already exists in the dictionary in another way: your card keeps your values, the admin will decide.",
  "dcf.addedN": "{n} words already exist in the dictionary in another way: your cards keep your values, the admin will decide.",
  "dcf.title": "Make a suggestion",
  "dcf.intro": "“{w}” ({lang}) already has several meanings in the shared dictionary. What do you suggest?",
  "dcf.introHint": "The admin will decide. Meanwhile your card keeps its values and the dictionary is not changed.",
  "dcf.optExisting": "Keep meaning {n}",
  "dcf.optMine": "Keep mine",
  "dcf.optBoth": "Both combined",
  "dcf.comment": "Comment (optional)",
  "dcf.commentPh": "E.g. both mean the same thing",
  "dcf.commentHint": "Text only, 200 characters max. Seen only by the admin. No personal information.",
  "dcf.send": "Send",
  "dcf.sent": "Suggestion sent to the admin.",
  "dcf.err.pick": "Choose one of the options.",
  "dcf.err.long": "Comment too long ({n} characters max).",
  "dcf.err.done": "The admin has just decided this case.",
  "dcf.err.gone": "This case is no longer available.",
  "dcf.err.net": "Can't send right now (connection?). Try again later."
});
