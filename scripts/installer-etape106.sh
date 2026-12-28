#!/bin/bash
# Étape 106 : amis communs avec le dashboard (D-vocab-8). À lancer dans « vocab-outils », après git pull :
#   bash /vocab/deploy/scripts/installer-etape106.sh
# Relançable. S'arrête à la première erreur ; dump de la base avant tout changement. N'affiche jamais de secret.
# Pour tout arrêter : voir l'en-tête de sql/etape106.sql.
set -euo pipefail
cd /vocab/deploy
ENV=/vocab/secrets/.env
. "$ENV"
export PGPASSWORD=$POSTGRES_PASSWORD
DB="postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres"

if [ "$(grep -c '^DASHBOARD_API_KEY=nk_' "$ENV")" = 1 ]; then echo "1. clé du dashboard : présente"
else echo "1. clé du dashboard : ABSENTE (aucune synchronisation jusqu'à ce qu'elle soit posée)"; fi
D=/vocab/dumps/avant-etape106.dump
[ -s "$D" ] || { pg_dump -Fc "$DB" -f "$D.tmp" && mv "$D.tmp" "$D"; }
echo "2. dump : $(( $(stat -c %s "$D") / 1024 )) Ko"
psql "$DB" -X -q -v ON_ERROR_STOP=1 -1 -f sql/etape106.sql -x | grep -E '^(table_amis|planificateur|droits) '
echo "3. base : OK"
for _ in $(seq 20); do
  R=$(curl -s -m 10 -H "Host: $API_HOST" "http://127.0.0.1:$WEB_PORT/functions/v1/amis" || true)
  case "$R" in *'"version":"106"'*) break;; esac
  sleep 3
done
echo "4. fonction amis : $R"
echo "5. comptes reliés à nuagepean : $(psql "$DB" -X -q -At -c "select count(distinct user_id) from auth.identities where provider = 'custom:nuagepean'")"
SECRET=$(psql "$DB" -X -q -At -c "select decrypted_secret from vault.decrypted_secrets where name = 'PUSH_CRON_SECRET' limit 1")
echo "6. premier passage : $(printf 'x-push-secret: %s' "$SECRET" | curl -s -m 60 -X POST -H "Host: $API_HOST" -H 'Content-Type: application/json' -H @- -d '{"action":"sync"}' "http://127.0.0.1:$WEB_PORT/functions/v1/amis" || true)"
echo FIN
