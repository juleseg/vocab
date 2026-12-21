#!/bin/bash
# Étape 101 : installe le journal du dashboard. À lancer dans « vocab-outils », après git pull :
#   bash /vocab/deploy/scripts/installer-etape101.sh
# Relançable. S'arrête à la première erreur ; dump de la base avant tout changement. N'affiche jamais de secret.
set -euo pipefail
cd /vocab/deploy
ENV=/vocab/secrets/.env
. "$ENV"
export PGPASSWORD=$POSTGRES_PASSWORD
DB="postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres"
COMPOSE="docker compose --env-file $ENV"

if [ "$(grep -c '^DASHBOARD_API_KEY=nk_' "$ENV")" = 1 ]; then echo "1. clé du dashboard : présente"
else echo "1. clé du dashboard : ABSENTE (le reste s'installe, la file attendra la clé 3 jours)"; fi

$COMPOSE config -q
D=/vocab/dumps/avant-etape101.dump
[ -s "$D" ] || { pg_dump -Fc "$DB" -f "$D.tmp" && mv "$D.tmp" "$D"; }
echo "2. dump : $(( $(stat -c %s "$D") / 1024 )) Ko"
psql "$DB" -X -q -v ON_ERROR_STOP=1 -1 -f sql/etape101.sql >/dev/null
echo "3. base : OK"
$COMPOSE up -d functions >/dev/null 2>&1
docker restart vocab-functions vocab-db-backup >/dev/null
echo "4. fonctions redémarrées"
for _ in $(seq 20); do
  R=$(curl -s -m 10 -H "Host: $API_HOST" "http://127.0.0.1:$WEB_PORT/functions/v1/journal" || true)
  case "$R" in *'"ready"'*) break;; esac
  sleep 3
done
echo "5. fonction journal : $R"
for f in send-push backup; do echo "   $f : $(curl -s -m 20 -H "Host: $API_HOST" "http://127.0.0.1:$WEB_PORT/functions/v1/$f")"; done
psql "$DB" -X -q -At -c "select public.journal_svc_add('info', 'deploiement', 'Étape 101 installée : Vocab écrit dans le journal du dashboard')" -c "select public.journal_cron_call()" >/dev/null
sleep 12
echo "6. envoi : $(psql "$DB" -X -q -At -c "select content from net._http_response where content like '%\"sent\"%' order by id desc limit 1")"
echo "   reste dans la file : $(psql "$DB" -X -q -At -c "select count(*) from public.journal_queue")"
echo FIN
