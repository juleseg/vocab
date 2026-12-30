#!/bin/bash
# Étape 108 : notifications réglées dans le dashboard (D-vocab-9). À lancer dans « vocab-outils », après git pull :
#   bash /vocab/deploy/scripts/installer-etape108.sh
# Relançable. S'arrête à la première erreur ; dump de la base avant tout changement. N'affiche jamais de secret.
# Ordre voulu : tant que la base n'est pas complétée (dernier point), les notifications partent comme avant.
# Pour tout arrêter : voir l'en-tête de sql/etape108.sql.
set -euo pipefail
cd /vocab/deploy
ENV=/vocab/secrets/.env
. "$ENV"
export PGPASSWORD=$POSTGRES_PASSWORD
DB="postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres"
FN="http://127.0.0.1:$WEB_PORT/functions/v1/send-push"

[ "$(grep -c '^DASHBOARD_API_KEY=nk_' "$ENV")" = 1 ] || { echo "1. clé du dashboard : ABSENTE, rien n'est installé"; exit 1; }
echo "1. clé du dashboard : présente"
D=/vocab/dumps/avant-etape108.dump
[ -s "$D" ] || { pg_dump -Fc "$DB" -f "$D.tmp" && mv "$D.tmp" "$D"; }
echo "2. dump : $(( $(stat -c %s "$D") / 1024 )) Ko"
docker restart vocab-functions >/dev/null
R=
for _ in $(seq 20); do
  sleep 3
  R=$(curl -s -m 10 -H "Host: $API_HOST" "$FN" || true)
  case "$R" in *'"version":"46"'*) break;; esac
done
echo "3. fonction send-push : $R"
case "$R" in *'"version":"46"'*'"dashboard":true'*) ;; *) echo "   version 46 attendue avec la clé : arrêt, la base n'est pas changée"; exit 1;; esac
SECRET=$(psql "$DB" -X -q -At -c "select decrypted_secret from vault.decrypted_secrets where name = 'PUSH_CRON_SECRET' limit 1")
R=$(printf 'x-push-secret: %s' "$SECRET" | curl -s -m 30 -X POST -H "Host: $API_HOST" -H 'Content-Type: application/json' -H @- -d '{"action":"sujets"}' "$FN" || true)
echo "4. sujets déclarés au dashboard : $R"
case "$R" in *'"ok":true'*) ;; *) echo "   arrêt : la base n'est pas changée, les notifications partent comme avant"; exit 1;; esac
psql "$DB" -X -q -v ON_ERROR_STOP=1 -1 -f sql/etape108.sql -x | grep -E '^(regles|reglages|droits) '
echo "5. base : OK, le dashboard est demandé avant chaque notification"
echo "6. sujets déjà coupés dans Vocab (gardés) : $(psql "$DB" -X -q -At -c "select count(*) from public.notification_prefs where not (cat_reminders and cat_streak and cat_friends and cat_announcements)") compte(s)"
echo FIN
