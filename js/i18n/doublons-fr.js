"use strict";

// === TEXTES : FAUX DOUBLONS DU DICTIONNAIRE (ÉTAPE 63), français ===
// Côté utilisateur (dcf.*, js/doublons.js) et administration (adc.*, js/screens/admin-doublons.js) ;
// + dict.act.conflict (historique d'un sens). Chargé après les fichiers principaux.
Object.assign(I18N.fr, {
  "dcf.tag": "Déjà au dictionnaire autrement",
  "dcf.note": "Ce mot existe déjà dans le dictionnaire autrement.",
  "dcf.propose": "Faire une proposition",
  "dcf.proposeAgain": "Modifier ma proposition",
  "dcf.pending": "Proposition envoyée, en attente de l'admin.",
  "dcf.edHint": "📖 Ce mot a déjà plusieurs sens dans le dictionnaire commun : ta carte gardera tes valeurs et tu pourras faire une proposition.",
  "dcf.added": "Ce mot existe déjà dans le dictionnaire autrement : ta carte garde tes valeurs, l'admin décidera.",
  "dcf.addedN": "{n} mots existent déjà dans le dictionnaire autrement : tes cartes gardent tes valeurs, l'admin décidera.",
  "dcf.title": "Faire une proposition",
  "dcf.intro": "« {w} » ({lang}) a déjà plusieurs sens dans le dictionnaire commun. Que proposes-tu ?",
  "dcf.introHint": "L'admin décidera. En attendant, ta carte garde ses valeurs et le dictionnaire n'est pas modifié.",
  "dcf.optExisting": "Garder le sens {n}",
  "dcf.optMine": "Garder le mien",
  "dcf.optBoth": "Les deux combinés",
  "dcf.comment": "Commentaire (facultatif)",
  "dcf.commentPh": "Ex. : les deux veulent dire la même chose",
  "dcf.commentHint": "Texte seul, 200 caractères au plus. Visible seulement par l'admin. Pas d'informations personnelles.",
  "dcf.send": "Envoyer",
  "dcf.sent": "Proposition envoyée à l'admin.",
  "dcf.err.pick": "Choisis une des propositions.",
  "dcf.err.long": "Commentaire trop long ({n} caractères au plus).",
  "dcf.err.done": "L'admin vient de trancher ce cas.",
  "dcf.err.gone": "Ce cas n'est plus disponible.",
  "dcf.err.net": "Envoi impossible pour l'instant (connexion ?). Réessaie plus tard."
});
