"use strict";

// ====================================================================================================
// js/i18n/dico-en.js — I18N : ENGLISH (en), langues, dictionnaire et blocs courts (5e morceau de l'ancien en.js, étape 65)
// Profil de langues (étape 35), dictionnaire commun (36), langues étudiées d'une liste (37), invitation à activer
// les notifications (38), À propos (39), noms des réponses ans.* (56), fréquence de passage de Claude (59).
// ====================================================================================================

// --- Étape 35 : profil de langues souple ---
Object.assign(I18N.en, {
  "auth.targetHint": "The language you're learning. You can add more in Settings.",
  "prof.title": "Languages", "prof.help": "App language: {ui}. For each language you're learning, an optional helper language. The card shows the language you're learning in large, then the app language, then the helper language.",
  "prof.none": "None", "prof.support": "Helper language (optional)", "prof.supportHint": "An extra translation under the app language (e.g. English when learning Korean).",
  "prof.otherLangs": "Other languages (added to your profile)", "prof.shown": "Languages shown", "prof.shownHint": "Language you're learning, app language, then the profile's helper language.",
  "prof.likeProfile": "Same as profile ({lang})", "prof.listSupportHint": "Replaces the profile's helper language for this list only.",
  "prof.noSupportWarn": "No translation will be shown: the language you're learning is the app language. Choose a helper language.",
  "prof.default": "default", "prof.remove": "Remove", "prof.add": "Add a language you're learning",
  "prof.added": "{lang} added to your languages", "prof.allAdded": "All languages are already in your profile",
  "prof.removeTitle": "Remove: {lang}", "prof.removeText": "No list is deleted ({n} list(s) in this language). They keep their language, without a helper language.",
  "card.exampleTr": "Example translation ({lang})",
  "bulk.kind.posOf": "Part of speech ({lang})", "bulk.kind.exOf": "Example ({lang})", "bulk.kind.exTrOf": "Example translation {lang} → {to}",
  "bulk.format": "Default columns: app language;helper language;language you're learning;example;tags;part of speech — tags separated by commas, empty columns allowed. With a header line (language codes or names, pos_<code>, ex_<code>, ex_<code>_<code2>, tags), columns are matched automatically.",
  "upd.cat.example": "Missing example or example translation", "fx.f.example": "Examples and their translations (vocabulary)",
  "save.migratedV5": "Data updated (version 5: language profile, examples per language). A backup was exported just before."
});

// --- Étape 36 : dictionnaire commun (shared dictionary) ---
Object.assign(I18N.en, {
  "card.autoField": "Filled automatically (shared dictionary or Claude): please check",
  "dict.chooseTitle": "Which meaning?",
  "dict.chooseText": "“{w}” ({lang}) has several meanings in the shared dictionary. Which one fits this card?",
  "dict.newSense": "New meaning",
  "dict.newSenseAll": "New meaning for the next {n} words",
  "dict.filled": "{n} field(s) filled from the shared dictionary",
  "dict.migTitle": "Shared dictionary",
  "dict.migProgress": "Linking cards to the shared dictionary: {i} / {n}",
  "dict.pause": "Pause",
  "dict.migDone": "{n} card(s) linked to the shared dictionary",
  "dict.migPaused": "Linking to the shared dictionary paused: {n} card(s) left.",
  "dict.resume": "Resume",
  "dict.later": "Later",
  "dict.limit": "Daily limit reached for the shared dictionary: the rest will continue tomorrow.",
  "dict.edLinked": "📖 Linked to the shared dictionary. A field you change here changes right away for you and is sent as a suggestion.",
  "dict.edFound": "📖 Found in the shared dictionary: empty fields filled (please check).",
  "dict.edNone": "📖 Not in the shared dictionary yet: a new meaning will be created.",
  "dict.edMany": "📖 Several meanings in the shared dictionary. Which one?",
  "dict.edSearching": "📖 Searching the shared dictionary…",
  "dict.edChange": "Choose another meaning"
});

// Étape 37 : langues étudiées d'une liste, progression par langue
Object.assign(I18N.en, {
  "save.migratedV6": "Data updated (version 6: learning languages per list, progress per language). A backup was exported just before.",
  "study.add": "Add a learning language to the list",
  "study.title": "Learning languages — {name}",
  "study.intro": "A list can have several learning languages: same cards, separate progress for each language.",
  "study.folderNote": "Applied to every list in the folder ({n}).",
  "study.current": "Learning languages",
  "study.main": "main",
  "study.mainHint": "Main language of the list (change it in “Languages”).",
  "study.listsN": "{n} list(s)",
  "study.langDue": "{n} to review",
  "study.langGaps": "{n} to complete",
  "study.langDueShort": "{l} {n}",
  "study.pick": "Language to add",
  "study.fromProfile": "My learning languages",
  "study.otherLangs": "Other languages (added to my profile)",
  "study.zeroHint": "Progress in the new language starts from zero; the other languages don't change.",
  "study.addBtn": "Add",
  "study.already": "{lang} is already a learning language of this list.",
  "study.addedN": "{lang} added ({n} list(s)).",
  "study.filling": "Searching the shared dictionary…",
  "study.bilanBtn": "Summary",
  "study.bilanTitle": "{lang} — {name}",
  "study.bilanFilled": "{n} field(s) filled right away from the shared dictionary.",
  "study.bilanComplete": "Complete cards in {lang}",
  "study.bilanToFill": "Cards to complete",
  "study.bilanWords": "missing word",
  "study.bilanPos": "missing part of speech",
  "study.bilanEx": "missing example (or its translation)",
  "study.zero": "Progress in {lang} starts from zero; the other languages don't change.",
  "study.genHint": "Conjugation, fill-in-the-blank, error and rule cards have their own language. You can generate some in {lang}.",
  "study.genHintHas": "The {n} conjugation, fill-in-the-blank, error or rule card(s) keep their language. You can generate some in {lang}.",
  "study.genBtn": "Generate cards in {lang}",
  "study.completeBtn": "Complete with Claude",
  "study.howHint": "{n} card(s) to complete in {lang} (words, part of speech, examples). Everything goes through “To review”; accepted values also go to the shared dictionary.",
  "study.how.queue": "Ask Claude",
  "study.how.paste": "Copy-paste",
  "study.how.file": "File for Claude",
  "study.nothing": "Everything is already complete in {lang}.",
  "study.remove": "Remove",
  "study.removeTitle": "Remove {lang}?",
  "study.removeText": "{lang} will no longer be a learning language of this list. Your progress in {lang} is kept (hidden) and comes back if you add this language again. Words are not deleted.",
  "study.removed": "{lang} removed.",
  "study.readOnly": "Read-only shared list: the language is added for you only, but missing fields can't be completed; only cards already filled in this language will be reviewed.",
  "study.sharedNote": "Shared list: the language is added for you only (your languages, your progress). Words you add are saved in the shared cards, where they stay hidden for members who don't study this language.",
  "study.reviewLangs": "Languages",
  "study.reviewLangsHint": "None = all. Each card is asked in one language only.",
  "study.dirFor": "Direction — {lang}",
  "study.updCat": "Learning: {lang}",
  "study.updCatHint": "words, part of speech and examples in this language",
  "study.exField": "Example ({lang})",
  "study.exTrField": "Example {lang} → {to}",
  "study.genLang": "Language of the cards",
  "study.byLang": "By learning language",
  "study.statLine": "{n} cards · {d} to review · success {r}",
  "study.statDays": "7 days: {r} review(s), {p}% “Got it” · {s} day(s) in a row"
});

// --- Étape 38 : invitation à activer les notifications ---
Object.assign(I18N.en, {
  "ni.title": "Turn on notifications",
  "ni.text": "Get a reminder for your daily goal, when your streak is in danger and when a friend writes to you.",
  "ni.hint": "You can turn them off at any time in Settings → Notifications.",
  "ni.enable": "Turn on",
  "ni.later": "Later",
  "ni.ok": "Got it",
  "ni.ios.title": "Install the app first",
  "ni.ios.text": "On iPhone and iPad, notifications only work in the app installed on the Home Screen (iOS 16.4 or later).",
  "ni.ios.s1": "In Safari, tap the Share button (square with an arrow).",
  "ni.ios.s2": "Choose “Add to Home Screen”, then “Add”.",
  "ni.ios.s3": "Open Vocab from the Home Screen: you will be offered to turn on notifications.",
  "ni.denied.title": "Notifications are blocked",
  "ni.denied.text": "Notifications are blocked for this site in the browser. The app can't ask again: you need to allow them in the settings.",
  "ni.denied.ios": "iPhone / iPad: Settings → Notifications → Vocab → Allow Notifications.",
  "ni.denied.android": "Android (Chrome): tap ⋮ → Settings → Site settings → Notifications, then allow vocab.nuagepean.fr (or long-press the Vocab icon → App info → Notifications).",
  "ni.denied.desktop": "Computer: click the icon left of the address → Notifications → Allow.",
  "ni.denied.after": "Then reopen the app and tap Settings → Notifications → Turn on.",
  "ni.al.help": "how to turn them back on"
});

// === Step 39: About, app sharing, what's new ===
Object.assign(I18N.en, {
  "about.title": "About",
  "about.open": "About the app",
  "about.version": "Version {v}",
  "about.desc": "A language review app: vocabulary, conjugation and grammar.",
  "about.tutorial": "Replay the tutorial",
  "about.shareTitle": "Share the app",
  "about.shareHelp": "Send the app to someone, or show them the QR code.",
  "about.share": "Share",
  "about.copy": "Copy link",
  "about.shareText": "I'm learning languages with Vocab, a free app. Give it a try:",
  "about.copied": "Link copied",
  "about.copyFail": "Couldn't copy. Address: {url}",
  "about.qrAlt": "QR code of the app address",
  "about.qrHelp": "Scan it with a phone camera.",
  "about.news": "What's new",
  "wn.title": "What's new (version {v})",
  "wn.all": "See all",
  "wn.ok": "OK"
});

// === ÉTAPE 56 : NOMS DES RÉPONSES ===
// Boutons de réponse (tous les modes, swipe, fin de session) : ans.known / ans.review / ans.unknown.
// Les catégories gardent les clés cat.known / cat.review / cat.unknown (Acquis / En cours / À apprendre).
Object.assign(I18N.en, {
  "ans.known": "Got it",
  "ans.review": "Unsure",
  "ans.unknown": "Missed"
});

// === STEP 59: HOW OFTEN CLAUDE CHECKS IN ===
Object.assign(I18N.en, {
  "queue.cad.h1": "Claude checks in about every hour. Your request will be handled on its next visit: it's normal if it isn't immediate.",
  "queue.cad.h": "Claude checks in about every {n} hours. Your request will be handled on its next visit: it's normal if it isn't immediate.",
  "queue.cad.m1": "Claude checks in about every minute. Your request will be handled on its next visit: it's normal if it isn't immediate.",
  "queue.cad.m": "Claude checks in about every {n} minutes. Your request will be handled on its next visit: it's normal if it isn't immediate.",
  "queue.cad.none": "Claude checks in at regular intervals. Your request will be handled on its next visit: it's normal if it isn't immediate."
});
