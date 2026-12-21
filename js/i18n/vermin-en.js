"use strict";

// === I18N: MINIMUM VERSION ACCEPTED BY THE SERVER (STEP 88) — ENGLISH (en) ===
// "Update required" screen (js/version-minimale.js) and "Minimum accepted version" card in
// Administration → Notifications → Versions (js/screens/admin-versionmin.js). Loaded after connlocal-en.js.
Object.assign(I18N.en, {
  "vm.title": "Update required",
  "vm.text": "This version of the app ({v}) is too old: the server requires version {n} or later.",
  "vm.textNoMin": "This version of the app ({v}) is too old for the server.",
  "vm.keep": "Your data stays on this device: nothing is deleted and you stay signed in. What you did will be sent after the update.",
  "vm.reload": "Reload the app",
  "vm.still": "This is still version {v}: the new version may not be available yet. Try again in a few minutes.",
  "vm.back": "Version accepted again: sync is resuming.",
  "vm.logoutSure": "Confirm: sign out"
});
