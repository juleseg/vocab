"use strict";

// === I18N : REGULAR REMINDER TO TURN ON NOTIFICATIONS (ÉTAPE 74) — ENGLISH (en) ===
// Home banner (js/rappel-notifs.js) and the “Regular reminder” card of Administration → Notifications → “Invite to turn on”
// (js/screens/admin-rappel.js). Keys nrp.* (+ np.al.reminder_set for the log). Separate file, loaded after simple-en.js.
// Buttons from step 38: ni.enable, ni.later, ni.ok; “blocked” help: ni.denied.ios / android / desktop.

Object.assign(I18N.en, {
  "nrp.def": "Turn on notifications to get your review reminders and keep your streak.",
  "nrp.denied": "Notifications are blocked for Vocab on this device. To turn them back on:"
});
