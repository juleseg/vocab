"use strict";

// ====================================================================================================
// js/i18n/notifs-fr.js — I18N : FRANÇAIS (fr), notifications (4e morceau de l'ancien fr.js, étape 65)
// Notifications push (étape 32), notifications programmées et automatiques (34).
// ====================================================================================================

// Étape 32 : notifications push (Réglages → Notifications, bandeau, Administration → Notifications, fiche du compte).

Object.assign(I18N.fr, {
  "np.title": "Notifications", "np.thisDevice": "Cet appareil", "np.dev.on": "activées ✅", "np.dev.off": "désactivées", "np.dev.blocked": "bloquées par le navigateur",
  "np.devices": "Appareils abonnés pour ce compte : {n}",
  "np.enable": "Activer les notifications", "np.disable": "Désactiver sur cet appareil", "np.busy": "Patientez…",
  "np.askHint": "Le navigateur demandera ensuite votre autorisation.",
  "np.enabled": "Notifications activées", "np.disabled": "Notifications désactivées sur cet appareil", "np.saved": "Enregistré", "np.retry": "Réessayer",
  "np.needOnline": "Les notifications marchent seulement avec un compte en ligne, sur le site (vocab.nuagepean.fr) ou l'appli installée.",
  "np.missing": "Les notifications ne sont pas encore disponibles.",
  "np.missingAdmin": "Lancez le script SQL supabase-etape32.sql pour activer les notifications.",
  "np.ios": "Sur iPhone et iPad, installez d'abord l'appli : dans Safari, touchez Partager puis « Sur l'écran d'accueil ». Ouvrez ensuite Vocab depuis l'écran d'accueil et revenez ici (iOS 16.4 ou plus).",
  "np.iosOld": "Cet iPhone ou iPad ne reçoit pas les notifications des applis web. Mettez-le à jour (iOS 16.4 ou plus).",
  "np.unsupported": "Ce navigateur ne permet pas les notifications. Essayez Chrome, Edge, Firefox ou Safari récent.",
  "np.nosw": "Notifications disponibles seulement sur le site (vocab.nuagepean.fr) ou l'appli installée, pas dans cet aperçu.",
  "np.denied": "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (icône à gauche de l'adresse, ou Réglages → Notifications), puis revenez ici.",
  "np.noKey": "Les notifications ne sont pas encore prêtes sur le serveur.",
  "np.noKeyAdmin": "Clé publique VAPID absente : suivez le guide (secrets de la fonction send-push, puis un premier envoi ou admin_push_set_public_key).",
  "np.err.net": "Pas de connexion. Réessayez plus tard.", "np.err.other": "Erreur. Réessayez plus tard.",
  "np.err.notAllowed": "Autorisation pas donnée. Touchez à nouveau « Activer » pour réessayer.",
  "np.err.subscribe": "Impossible d'activer les notifications sur cet appareil.", "np.err.save": "Préférences non enregistrées. Réessayez.",
  "np.cats": "Catégories", "np.catsHint": "Pour tous vos appareils.",
  "np.cat.reminders": "Rappels", "np.cat.streak": "Série", "np.cat.friends": "Amis", "np.cat.announcements": "Annonces",
  "np.nuHint": "Choisis ce que tu reçois dans nuagepean, au même endroit pour toutes les applis : dans l'appli, par e-mail, ou rien.", "np.nuLink": "Régler mes notifications", "np.nuOff": "Tu avais coupé ces sujets dans Vocab. Ils restent coupés, même par e-mail, tant que tu ne les réactives pas :", "np.nuOn": "Réactiver",
  "np.quiet": "Heures calmes", "np.quietOn": "Pas de notification la nuit", "np.quietFrom": "De", "np.quietTo": "À",
  "np.quietHint": "À l'heure de cet appareil. Une notification prévue pendant ces heures arrive à la fin des heures calmes.",
  "np.offer.title": "Ne perds pas ta série", "np.offer.text": "Active les notifications pour recevoir un petit rappel. Tu peux choisir les catégories et les heures calmes dans les Réglages.",
  "np.offer.later": "Plus tard",
  "np.step33": "Étape 33 : envois programmés et automatiques (pas encore disponibles).",
  "np.testNone": "Aucun appareil abonné pour votre compte : activez d'abord les notifications dans Réglages → Notifications sur cet appareil.",
  "np.testDeferred": "Reporté par vos heures calmes."
});

// Étape 34 : notifications programmées et automatiques, vraie raison d'un échec d'envoi.

