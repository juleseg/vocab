#!/bin/bash
# Étape 102 : limites Claude par personne (D-vocab-4 du dashboard). À lancer dans « vocab-outils », après git pull :
#   bash /vocab/deploy/scripts/installer-etape102.sh
# Relançable. S'arrête à la première erreur ; dump de la base avant tout changement. N'affiche jamais de secret.
# Pour tout arrêter : voir l'en-tête de sql/etape102.sql.
set -euo pipefail
cd /vocab/deploy
ENV=/vocab/secrets/.env
. "$ENV"
export PGPASSWORD=$POSTGRES_PASSWORD
DB="postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres"

if [ "$(grep -c '^DASHBOARD_API_KEY=nk_' "$ENV")" = 1 ]; then echo "1. clé du dashboard : présente"
else echo "1. clé du dashboard : ABSENTE (les demandes partent sans limite jusqu'à ce qu'elle soit posée)"; fi
D=/vocab/dumps/avant-etape102.dump
[ -s "$D" ] || { pg_dump -Fc "$DB" -f "$D.tmp" && mv "$D.tmp" "$D"; }
echo "2. dump : $(( $(stat -c %s "$D") / 1024 )) Ko"
psql "$DB" -X -q -v ON_ERROR_STOP=1 -1 -f sql/etape102.sql -x | grep -E '^(file_filtree|declencheurs|planificateur|droits) '
echo "3. base : OK"
for _ in $(seq 20); do
  R=$(curl -s -m 10 -H "Host: $API_HOST" "http://127.0.0.1:$WEB_PORT/functions/v1/claude-quota" || true)
  case "$R" in *'"version":"102"'*) break;; esac
  sleep 3
done
echo "4. fonction claude-quota : $R"
echo "5. file : $(psql "$DB" -X -q -At -c "select string_agg(state || '=' || n, ' ') from (select state, count(*) n from public.claude_quota group by 1) x")"
echo FIN
