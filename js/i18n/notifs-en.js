"use strict";

// ====================================================================================================
// js/i18n/notifs-en.js — I18N : ENGLISH (en), notifications (4e morceau de l'ancien en.js, étape 65)
// Notifications push (étape 32), notifications programmées et automatiques (34).
// ====================================================================================================

// Étape 32 : notifications push (Réglages → Notifications, bandeau, Administration → Notifications, fiche du compte).

Object.assign(I18N.en, {
  "np.title": "Notifications", "np.thisDevice": "This device", "np.dev.on": "on ✅", "np.dev.off": "off", "np.dev.blocked": "blocked by the browser",
  "np.devices": "Subscribed devices for this account: {n}",
  "np.enable": "Turn on notifications", "np.disable": "Turn off on this device", "np.busy": "Please wait…",
  "np.askHint": "Your browser will then ask for permission.",
  "np.enabled": "Notifications on", "np.disabled": "Notifications off on this device", "np.saved": "Saved", "np.retry": "Try again",
  "np.needOnline": "Notifications only work with an online account, on the website (vocab.nuagepean.fr) or the installed app.",
  "np.missing": "Notifications are not available yet.",
  "np.missingAdmin": "Run the SQL script supabase-etape32.sql to turn on notifications.",
  "np.ios": "On iPhone and iPad, install the app first: in Safari, tap Share then “Add to Home Screen”. Then open Vocab from the home screen and come back here (iOS 16.4 or later).",
  "np.iosOld": "This iPhone or iPad cannot receive web app notifications. Update it (iOS 16.4 or later).",
  "np.unsupported": "This browser does not support notifications. Try a recent Chrome, Edge, Firefox or Safari.",
  "np.nosw": "Notifications are only available on the website (vocab.nuagepean.fr) or the installed app, not in this preview.",
  "np.denied": "Notifications are blocked for this site. Allow them in your browser settings (icon left of the address, or Settings → Notifications), then come back here.",
  "np.noKey": "Notifications are not ready on the server yet.",
  "np.noKeyAdmin": "VAPID public key missing: follow the guide (send-push function secrets, then a first send or admin_push_set_public_key).",
  "np.err.net": "No connection. Try again later.", "np.err.other": "Error. Try again later.",
  "np.err.notAllowed": "Permission not given. Tap “Turn on” again to retry.",
  "np.err.subscribe": "Could not turn on notifications on this device.", "np.err.save": "Preferences not saved. Try again.",
  "np.cats": "Categories", "np.catsHint": "For all your devices.",
  "np.cat.reminders": "Reminders", "np.cat.streak": "Streak", "np.cat.friends": "Friends", "np.cat.announcements": "Announcements",
  "np.nuHint": "Choose what you receive in nuagepean, in one place for all the apps: in the app, by e-mail, or nothing.", "np.nuLink": "Notification settings", "np.nuOff": "You had turned these topics off in Vocab. They stay off, e-mail included, until you turn them back on:", "np.nuOn": "Turn back on",
  "np.quiet": "Quiet hours", "np.quietOn": "No notifications at night", "np.quietFrom": "From", "np.quietTo": "To",
  "np.quietHint": "In this device's time. A notification due during these hours arrives when they end.",
  "np.offer.title": "Don't lose your streak", "np.offer.text": "Turn on notifications to get a short reminder. You can choose categories and quiet hours in Settings.",
  "np.offer.later": "Later",
  "np.step33": "Step 33: scheduled and automatic sends (not available yet).",
  "np.testNone": "No subscribed device for your account: first turn on notifications in Settings → Notifications on this device.",
  "np.testDeferred": "Postponed by your quiet hours."
});

// Step 34: scheduled and automatic notifications, real reason of a failed send.

