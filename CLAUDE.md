# Consignes pour Claude (vocab)

## Dashboard nuagepean (contrat d'échange)
- L'admin, la connexion unique, les tickets et les limites Claude de vocab dépendent du dashboard
  (dépôt privé juleseg/dashboard, https://dashboard.nuagepean.fr). Le contrat est dans ce dépôt :
  contrats/vocab.md (règles communes : contrats/README.md).
- AVANT de toucher à l'admin (RPC admin_* / mod_*, is_admin, has_perm, perm_guard), à l'auth (GoTrue, JWT_SECRET,
  ANON_KEY, fournisseur OIDC), aux push qui ouvrent l'admin, aux fonctions send-push et backup, aux limites
  Claude ou à la tâche planifiée : lire contrats/vocab.md.
- APRÈS chaque changement de ces API (RPC créée, renommée, supprimée, signature ou forme de retour changée,
  route ou secret déplacé) : mettre à jour contrats/vocab.md dans le même travail, par une PR sur
  juleseg/dashboard qui ne touche que ce fichier (tu peux la fusionner toi-même), avec une ligne datée au journal.
- Ne jamais casser une signature listée : ajouter une nouvelle fonction, la noter, et ne retirer l'ancienne que
  quand le dashboard a passé la demande correspondante en « Fait ».
- Au début de chaque travail, lire « Demandes en attente » : me proposer les D-vocab-* à faire (ne pas les lancer
  sans mon accord), puis les passer en « Fait » (date + commit/PR). Pour demander quelque chose au dashboard
  (nouvel écran, nouvelle donnée), ajouter une ligne A-vocab-<n>.
- Si juleseg/dashboard est inaccessible : ne rien deviner, et finir la réponse par un bloc « CONTRAT vocab »
  (texte à coller dans le projet dashboard) qui décrit le changement.
- Jamais de secret dans le contrat (seulement des noms de fichiers ou de variables).
