# Vocab sur le TrueNAS

Branche `truenas` : uniquement la configuration du serveur (aucun secret). Le site lui-même reste la branche `main`,
recopiée toutes les 5 minutes sur le TrueNAS par le service `site-sync`.

- Site : https://vocab.nuagepean.fr — API (Supabase auto-hébergé) : https://vocab-api.nuagepean.fr
- Dossier sur le TrueNAS : dataset `MainPool/apps/vocab` (`/mnt/MainPool/apps/vocab`)
  - `deploy/` cette branche · `site/` la branche main · `secrets/` .env et config.js (créés par setup.sh, jamais dans git)
  - `db/data` base PostgreSQL · `storage/` fichiers (images, sauvegardes de l'appli) · `dumps/` sauvegardes de la base
- Un seul port : 8095 (site + API), branché sur le tunnel Cloudflare (app cloudflared du TrueNAS).

## App TrueNAS « vocab-outils »
Boîte à outils (Alpine) avec accès à Docker : c'est d'elle qu'on lance la pile. Applications → vocab-outils → Shell :

```sh
cd /vocab/deploy && git pull                       # nouvelle configuration
sh scripts/setup.sh                                # dossiers + secrets (une seule fois, jamais écrasés)
docker compose --env-file /vocab/secrets/.env up -d   # démarre / met à jour la pile
docker compose --env-file /vocab/secrets/.env ps
```

## Services
db (supabase/postgres 17, pg_cron + pg_net), auth (GoTrue), rest (PostgREST), storage (fichiers sur disque),
functions (edge-runtime : send-push, backup), web (nginx : site + passerelle API + CORS), site-sync, db-backup
(pg_dump chaque nuit à 03:30, 14 jours).

## Copie depuis Supabase cloud
`scripts/migrate.sh dump | restore | files | verify` (voir l'en-tête du script). La base cloud est seulement lue.

## E-mails (étape 95)
GoTrue (service auth) envoie les codes à 6 chiffres (création de compte, mot de passe oublié, e-mail ajouté à un ancien
compte ; valables 15 min) par Gmail : compte nuagepean@gmail.com, mot de passe d'application « Vocab » dans
`/vocab/secrets/.env` (SMTP_PASS), saisi avec `sh /vocab/deploy/scripts/set-smtp.sh` (jamais dans git).
Modèles des e-mails : dossier `mail/` (FR, EN, KO dans le même message). SQL de la base : `sql/etape95.sql`
(`docker exec -i vocab-db psql -U postgres -v ON_ERROR_STOP=1 < /vocab/deploy/sql/etape95.sql`, relançable).

## Connexion unique nuagepean (étape 98)
Le dashboard https://dashboard.nuagepean.fr est le fournisseur d'identité (OpenID Connect) ; GoTrue reste l'émetteur des
jetons de Vocab (RLS, `auth.uid()`, `is_admin()`, `has_perm()`, hors ligne, push : inchangés). Le dashboard est déclaré
dans GoTrue comme fournisseur OIDC personnalisé `custom:nuagepean` (dans la base de GoTrue, pas dans `.env`) :

```sh
sh /vocab/deploy/scripts/set-nuage-sso.sh            # client_id puis secret (caché) ; crée ou met à jour
sh /vocab/deploy/scripts/set-nuage-sso.sh --status   # ce qui est enregistré (jamais le secret)
```

- URL de retour à déclarer dans le dashboard : `https://vocab-api.nuagepean.fr/auth/v1/callback` (`API_EXTERNAL_URL` + `/callback`).
- Après la connexion, GoTrue renvoie vers le site (`https://vocab.nuagepean.fr/?code=…`, toujours permis : même hôte que `SITE_URL`).
- Les claims `nuage_role` et `nuage_apps` sont copiés dans `user_metadata.custom_claims` (lus par le site).
- Comptes existants : reliés par e-mail vérifié. Nouveaux venus : compte créé, identifiant tiré de l'e-mail (`sql/etape98.sql`).

## Santé (étape 98)
`https://vocab-api.nuagepean.fr/health` : 200 (JSON de GoTrue) si GoTrue et PostgREST (connecté à la base) répondent,
sinon 503. Healthchecks Docker : db, auth, rest (`postgrest --ready`, serveur d'admin interne 3001), storage, functions
(port 9000), web (site + /health).

## Journal du dashboard (étape 101)
Les événements utiles (sauvegardes, pannes des crons et des fonctions, signalements, idées, messages, comptes, pics d'erreurs)
sont notés dans `journal_queue` (`sql/etape101.sql`), puis envoyés toutes les 5 minutes au journal du dashboard par la
fonction `journal`. Clé d'API de Vocab : `DASHBOARD_API_KEY` dans `/vocab/secrets/.env` (jamais dans git). Dashboard en
panne : la file attend 3 jours au plus, l'appli n'est jamais bloquée. Après un changement de clé :
`docker compose --env-file /vocab/secrets/.env up -d functions`.

## File d'attente Claude (tâche horaire du cloud)

La tâche planifiée appelle `https://vocab-api.nuagepean.fr/rest/v1/rpc/claude_*` avec un jeton au rôle limité `claude_file` :
seulement les fonctions de la file et `claude_dict_lookup` (dictionnaire en lecture), aucune table. `SERVICE_ROLE_KEY` reste ici.

- Droits : `sql/file-claude.sql` (relançable ; son en-tête dit comment couper l'accès).
- Clé : `sh /vocab/deploy/scripts/cle-file-claude.sh` dans vocab-outils, à coller dans les secrets réseau de l'environnement
  Claude « Vocab TrueNAS » (hôte `vocab-api.nuagepean.fr`, en-tête `Authorization`).
