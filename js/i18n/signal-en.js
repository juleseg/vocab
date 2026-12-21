"use strict";

// === I18N : SIGNALER UNE CARTE (ÉTAPE 84) — ENGLISH (en) ===
// Keys sgl.* (user, js/signalements.js), asg.* ("Reports" screen, js/screens/admin-signalements.js),
// mod.g.reports / mod.p.reports.* (moderator right), al.k.card_report / al.a.admin_reports (journal).
// Separate file, loaded after conjug-en.js.
Object.assign(I18N.en, {
  "sgl.flag": "Report a problem",
  "sgl.title": "Report this card",
  "sgl.help": "What is wrong?",
  "sgl.r.translation": "Wrong translation",
  "sgl.r.gender": "Wrong gender",
  "sgl.r.example": "Wrong example",
  "sgl.r.sound": "Bad sound or pronunciation",
  "sgl.r.other": "Something else",
  "sgl.already": "already reported",
  "sgl.thanks": "Thanks, it's reported",
  "sgl.fixed": "Thanks, fixed",
  "sgl.err.dup": "You already reported this card for this reason.",
  "sgl.err.day": "Limit reached: {n} reports a day. Try again tomorrow.",
  "sgl.err.blocked": "Your account cannot send reports.",
  "sgl.err.offline": "No connection: try again later.",
  "sgl.err.other": "The report was not sent. Try again later."
});
