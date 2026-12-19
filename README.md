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
Modèles des e-mails : dossier `mail/` (FR, EN, KO dans le même message). SQL de la base : `db/etape-95.sql`
(`docker exec -i vocab-db psql -U postgres -v ON_ERROR_STOP=1 < /vocab/deploy/db/etape-95.sql`, relançable).
