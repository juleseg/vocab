"use strict";

// ====================================================================================================
// js/i18n/dico-fr.js — I18N : FRANÇAIS (fr), langues, dictionnaire et blocs courts (5e morceau de l'ancien fr.js, étape 65)
// Profil de langues (étape 35), dictionnaire commun (36), langues étudiées d'une liste (37), invitation à activer
// les notifications (38), À propos (39), noms des réponses ans.* (56), fréquence de passage de Claude (59).
// ====================================================================================================

// --- Étape 35 : profil de langues souple ---
Object.assign(I18N.fr, {
  "auth.targetHint": "La langue que tu apprends. Tu pourras en ajouter d'autres dans les Réglages.",
  "prof.title": "Langues", "prof.help": "Langue de l'appli : {ui}. Pour chaque langue apprise, une langue d'aide facultative. La carte montre la langue apprise en grand, puis la langue de l'appli, puis la langue d'aide.",
  "prof.none": "Aucune", "prof.support": "Langue d'aide (facultatif)", "prof.supportHint": "Une traduction en plus, sous la langue de l'appli (ex. l'anglais pour apprendre le coréen).",
  "prof.otherLangs": "Autres langues (ajoutées au profil)", "prof.shown": "Langues affichées", "prof.shownHint": "Langue apprise, langue de l'appli, puis langue d'aide du profil.",
  "prof.likeProfile": "Comme le profil ({lang})", "prof.listSupportHint": "Remplace la langue d'aide du profil pour cette liste seulement.",
  "prof.noSupportWarn": "Aucune traduction ne sera affichée : la langue apprise est la langue de l'appli. Choisissez une langue d'aide.",
  "prof.default": "par défaut", "prof.remove": "Retirer", "prof.add": "Ajouter une langue apprise",
  "prof.added": "{lang} ajouté à vos langues apprises", "prof.allAdded": "Toutes les langues sont déjà dans votre profil",
  "prof.removeTitle": "Retirer : {lang}", "prof.removeText": "Aucune liste n'est supprimée ({n} liste(s) dans cette langue). Elles gardent leur langue, sans langue d'aide.",
  "card.exampleTr": "Traduction de l'exemple ({lang})",
  "bulk.kind.posOf": "Nature ({lang})", "bulk.kind.exOf": "Exemple ({lang})", "bulk.kind.exTrOf": "Traduction de l'exemple {lang} → {to}",
  "bulk.format": "Colonnes par défaut : langue de l'appli;langue d'aide;langue apprise;exemple;tags;nature — tags séparés par des virgules, colonnes vides permises. Avec une ligne d'en-tête (codes ou noms de langues, pos_<code>, ex_<code>, ex_<code>_<code2>, tags), les colonnes sont associées automatiquement.",
  "upd.cat.example": "Exemple ou traduction de l'exemple manquant", "fx.f.example": "Exemples et leurs traductions (vocabulaire)",
  "save.migratedV5": "Données mises à jour (version 5 : profil de langues, exemples par langue). Une sauvegarde a été exportée juste avant."
});

// --- Étape 36 : dictionnaire commun ---
Object.assign(I18N.fr, {
  "card.autoField": "Rempli automatiquement (dictionnaire commun ou Claude) : à vérifier",
  "dict.chooseTitle": "Quel sens ?",
  "dict.chooseText": "« {w} » ({lang}) a plusieurs sens dans le dictionnaire commun. Lequel correspond à cette carte ?",
  "dict.newSense": "Nouveau sens",
  "dict.newSenseAll": "Nouveau sens pour les {n} mots suivants",
  "dict.filled": "{n} case(s) remplie(s) depuis le dictionnaire commun",
  "dict.migTitle": "Dictionnaire commun",
  "dict.migProgress": "Liaison des cartes au dictionnaire commun : {i} / {n}",
  "dict.pause": "Pause",
  "dict.migDone": "{n} carte(s) reliée(s) au dictionnaire commun",
  "dict.migPaused": "Liaison au dictionnaire commun en pause : {n} carte(s) restante(s).",
  "dict.resume": "Reprendre",
  "dict.later": "Plus tard",
  "dict.limit": "Limite du jour atteinte pour le dictionnaire commun : la suite reprendra demain.",
  "dict.edLinked": "📖 Relié au dictionnaire commun. Une case modifiée ici change tout de suite chez vous et part comme proposition.",
  "dict.edFound": "📖 Trouvé dans le dictionnaire commun : cases vides remplies (à vérifier).",
  "dict.edNone": "📖 Pas encore dans le dictionnaire commun : un nouveau sens sera créé.",
  "dict.edMany": "📖 Plusieurs sens dans le dictionnaire commun. Lequel ?",
  "dict.edSearching": "📖 Recherche dans le dictionnaire commun…",
  "dict.edChange": "Choisir un autre sens"
});

// Étape 37 : langues étudiées d'une liste, progression par langue
Object.assign(I18N.fr, {
  "save.migratedV6": "Données mises à jour (version 6 : langues apprises par liste, progression par langue). Une sauvegarde a été exportée juste avant.",
  "study.add": "Ajouter une langue apprise à la liste",
  "study.title": "Langues apprises — {name}",
  "study.intro": "Une liste peut avoir plusieurs langues apprises : mêmes cartes, progression séparée pour chaque langue.",
  "study.folderNote": "Appliqué à toutes les listes du dossier ({n}).",
  "study.current": "Langues apprises",
  "study.main": "principale",
  "study.mainHint": "Langue principale de la liste (se change dans « Langues »).",
  "study.listsN": "{n} liste(s)",
  "study.langDue": "{n} à réviser",
  "study.langGaps": "{n} à compléter",
  "study.langDueShort": "{l} {n}",
  "study.pick": "Langue à ajouter",
  "study.fromProfile": "Mes langues apprises",
  "study.otherLangs": "Autres langues (ajoutées à mon profil)",
  "study.zeroHint": "La progression dans la nouvelle langue part de zéro ; les autres langues ne changent pas.",
  "study.addBtn": "Ajouter",
  "study.already": "{lang} est déjà une langue apprise de cette liste.",
  "study.addedN": "{lang} ajouté ({n} liste(s)).",
  "study.filling": "Recherche dans le dictionnaire commun…",
  "study.bilanBtn": "Bilan",
  "study.bilanTitle": "{lang} — {name}",
  "study.bilanFilled": "{n} case(s) remplie(s) tout de suite depuis le dictionnaire commun.",
  "study.bilanComplete": "Cartes complètes en {lang}",
  "study.bilanToFill": "Cartes à compléter",
  "study.bilanWords": "mot manquant",
  "study.bilanPos": "nature grammaticale manquante",
  "study.bilanEx": "exemple (ou sa traduction) manquant",
  "study.zero": "La progression en {lang} part de zéro ; les autres langues ne changent pas.",
  "study.genHint": "Conjugaison, textes à trous, erreurs et règles : ces cartes ont leur propre langue. Tu peux en générer en {lang}.",
  "study.genHintHas": "Les {n} carte(s) de conjugaison, textes à trous, erreurs ou règles gardent leur langue. Tu peux en générer en {lang}.",
  "study.genBtn": "Générer des cartes en {lang}",
  "study.completeBtn": "Compléter avec Claude",
  "study.howHint": "{n} carte(s) à compléter en {lang} (mots, nature, exemples). Tout passe par « À valider » ; les valeurs acceptées vont aussi dans le dictionnaire commun.",
  "study.how.queue": "Demander à Claude",
  "study.how.paste": "Copier-coller",
  "study.how.file": "Fichier pour Claude",
  "study.nothing": "Tout est déjà complet en {lang}.",
  "study.remove": "Retirer",
  "study.removeTitle": "Retirer {lang} ?",
  "study.removeText": "{lang} ne sera plus une langue apprise de cette liste. Ta progression en {lang} est gardée (cachée) et revient si tu rajoutes cette langue. Les mots ne sont pas effacés.",
  "study.removed": "{lang} retiré.",
  "study.readOnly": "Liste commune en lecture seule : la langue est ajoutée pour toi seulement, mais les cases manquantes ne peuvent pas être complétées ; seules les cartes déjà remplies dans cette langue seront révisées.",
  "study.sharedNote": "Liste commune : la langue n'est ajoutée que pour toi (tes langues, ta progression). Les mots ajoutés sont enregistrés dans les cartes communes, où ils restent cachés pour les membres qui n'étudient pas cette langue.",
  "study.reviewLangs": "Langues",
  "study.reviewLangsHint": "Aucune = toutes. Chaque carte est posée dans une seule langue.",
  "study.dirFor": "Sens — {lang}",
  "study.updCat": "Langue apprise : {lang}",
  "study.updCatHint": "mots, nature et exemples dans cette langue",
  "study.exField": "Exemple ({lang})",
  "study.exTrField": "Exemple {lang} → {to}",
  "study.genLang": "Langue des cartes",
  "study.byLang": "Par langue apprise",
  "study.statLine": "{n} cartes · {d} à réviser · réussite {r}",
  "study.statDays": "7 jours : {r} révision(s), {p} % « Trouvé » · {s} jour(s) d'affilée"
});

// --- Étape 38 : invitation à activer les notifications ---
Object.assign(I18N.fr, {
  "ni.title": "Activer les notifications",
  "ni.text": "Reçois un rappel pour ton objectif du jour, quand ta série est en danger et quand un ami t'écrit.",
  "ni.hint": "Tu peux les couper à tout moment dans Réglages → Notifications.",
  "ni.enable": "Activer",
  "ni.later": "Plus tard",
  "ni.ok": "Compris",
  "ni.ios.title": "Installer l'appli d'abord",
  "ni.ios.text": "Sur iPhone et iPad, les notifications marchent seulement dans l'appli installée sur l'écran d'accueil (iOS 16.4 ou plus).",
  "ni.ios.s1": "Dans Safari, touche le bouton Partager (carré avec une flèche).",
  "ni.ios.s2": "Choisis « Sur l'écran d'accueil », puis « Ajouter ».",
  "ni.ios.s3": "Ouvre Vocab depuis l'écran d'accueil : la proposition d'activer les notifications apparaîtra.",
  "ni.denied.title": "Notifications bloquées",
  "ni.denied.text": "Les notifications sont refusées pour ce site dans le navigateur. L'appli ne peut plus les redemander : il faut les autoriser dans les réglages.",
  "ni.denied.ios": "iPhone / iPad : Réglages → Notifications → Vocab → Autoriser les notifications.",
  "ni.denied.android": "Android (Chrome) : touche ⋮ → Paramètres → Paramètres des sites → Notifications, puis autorise vocab.nuagepean.fr (ou appui long sur l'icône Vocab → Infos sur l'appli → Notifications).",
  "ni.denied.desktop": "Ordinateur : clique sur l'icône à gauche de l'adresse → Notifications → Autoriser.",
  "ni.denied.after": "Ensuite, rouvre l'appli et touche Réglages → Notifications → Activer.",
  "ni.al.help": "explication pour réactiver"
});

// === Étape 39 : À propos, partage de l'appli, nouveautés ===
Object.assign(I18N.fr, {
  "about.title": "À propos",
  "about.open": "À propos de l'appli",
  "about.version": "Version {v}",
  "about.desc": "Appli de révision de langues : vocabulaire, conjugaison et grammaire.",
  "about.tutorial": "Revoir le tutoriel",
  "about.shareTitle": "Partager l'appli",
  "about.shareHelp": "Envoyez l'appli à quelqu'un, ou montrez-lui le QR code.",
  "about.share": "Partager",
  "about.copy": "Copier le lien",
  "about.shareText": "J'apprends des langues avec Vocab, une appli gratuite. Essaie-la :",
  "about.copied": "Lien copié",
  "about.copyFail": "Copie impossible. Adresse : {url}",
  "about.qrAlt": "QR code de l'adresse de l'appli",
  "about.qrHelp": "À scanner avec l'appareil photo d'un téléphone.",
  "about.news": "Nouveautés",
  "wn.title": "Quoi de neuf (version {v})",
  "wn.all": "Tout voir",
  "wn.ok": "OK"
});

// === ÉTAPE 56 : NOMS DES RÉPONSES ===
// Boutons de réponse (tous les modes, swipe, fin de session) : ans.known / ans.review / ans.unknown.
// Les catégories gardent les clés cat.known / cat.review / cat.unknown (Acquis / En cours / À apprendre).
Object.assign(I18N.fr, {
  "ans.known": "Trouvé",
  "ans.review": "Hésité",
  "ans.unknown": "Raté"
});

// === ÉTAPE 59 : FRÉQUENCE DE PASSAGE DE CLAUDE ===
// Message visible par tous (onglet Claude, fenêtres « Demander à Claude ») + réglage admin (écran « Demandes à Claude »).
Object.assign(I18N.fr, {
  "queue.cad.h1": "Claude passe environ toutes les heures. Ta demande sera traitée à son prochain passage : c'est normal si ce n'est pas immédiat.",
  "queue.cad.h": "Claude passe environ toutes les {n} heures. Ta demande sera traitée à son prochain passage : c'est normal si ce n'est pas immédiat.",
  "queue.cad.m1": "Claude passe environ toutes les minutes. Ta demande sera traitée à son prochain passage : c'est normal si ce n'est pas immédiat.",
  "queue.cad.m": "Claude passe environ toutes les {n} minutes. Ta demande sera traitée à son prochain passage : c'est normal si ce n'est pas immédiat.",
  "queue.cad.none": "Claude passe à intervalles réguliers. Ta demande sera traitée à son prochain passage : c'est normal si ce n'est pas immédiat."
});
