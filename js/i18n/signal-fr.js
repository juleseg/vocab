"use strict";

// === I18N : SIGNALER UNE CARTE (ÉTAPE 84) — FRANÇAIS (fr) ===
// Clés sgl.* (utilisateur, js/signalements.js), asg.* (écran « Signalements », js/screens/admin-signalements.js),
// mod.g.reports / mod.p.reports.* (case de droit des modérateurs), al.k.card_report / al.a.admin_reports (journal).
// Fichier à part, chargé après conjug-fr.js.
Object.assign(I18N.fr, {
  "sgl.flag": "Signaler un problème",
  "sgl.title": "Signaler cette carte",
  "sgl.help": "Qu'est-ce qui ne va pas ?",
  "sgl.r.translation": "Mauvaise traduction",
  "sgl.r.gender": "Mauvais genre",
  "sgl.r.example": "Exemple faux",
  "sgl.r.sound": "Son ou prononciation mauvais",
  "sgl.r.other": "Autre problème",
  "sgl.already": "déjà signalé",
  "sgl.thanks": "Merci, c'est signalé",
  "sgl.fixed": "Merci, corrigé",
  "sgl.err.dup": "Tu as déjà signalé cette carte pour ce motif.",
  "sgl.err.day": "Limite atteinte : {n} signalements par jour. Réessaie demain.",
  "sgl.err.blocked": "Ton compte ne peut pas envoyer de signalement.",
  "sgl.err.offline": "Pas de connexion : réessaie plus tard.",
  "sgl.err.other": "Le signalement n'est pas parti. Réessaie plus tard."
});
