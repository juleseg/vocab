#!/bin/bash
# Droits de l'API (sql/droits-api.sql). À lancer dans « vocab-outils » :  bash /vocab/deploy/scripts/installer-droits-api.sh
# Relançable. Dump de la base, puis droits actuels écrits dans un fichier de retour arrière, puis correction. N'affiche aucun secret.
# RETOUR ARRIÈRE : même commande avec le mot « annuler » (remet les droits d'avant la première installation).
set -euo pipefail
cd "$(dirname "$0")/.."
. /vocab/secrets/.env
export PGPASSWORD=$POSTGRES_PASSWORD
DB="postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres"
D=/vocab/dumps/avant-droits-api.dump
R=/vocab/dumps/avant-droits-api-retour.sql
if [ "${1:-}" = annuler ]; then psql "$DB" -X -q -v ON_ERROR_STOP=1 -1 -f "$R"; echo "droits d'avant remis"; exit 0; fi
if [ ! -s "$D" ]; then pg_dump -Fc "$DB" -f "$D.tmp"; mv "$D.tmp" "$D"; fi   # échec du dump = arrêt, rien n'est changé
echo "1. dump : $(( $(stat -c %s "$D") / 1024 )) Ko"
if [ ! -s "$R" ]; then
psql "$DB" -X -q -At -v ON_ERROR_STOP=1 > "$R.tmp" <<'SQL'
select format('grant execute on routine %s to %I;', p.oid::regprocedure, g.r)
  from pg_proc p, (values ('anon'), ('authenticated')) g(r)
 where p.pronamespace = 'public'::regnamespace and has_function_privilege(g.r, p.oid, 'execute')
union all
select format('grant %s on %s %s to %I;', a.privilege_type, case c.relkind when 'S' then 'sequence' else 'table' end, c.oid::regclass, a.grantee::regrole)
  from pg_class c, aclexplode(c.relacl) a
 where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S')
   and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
union all
select format('alter default privileges for role %I in schema public grant all on %s to anon, authenticated;', r, o)
  from (values ('postgres'), ('supabase_admin')) x(r), (values ('functions'), ('tables'), ('sequences')) y(o)
union all select 'notify pgrst, ''reload schema'';';
SQL
mv "$R.tmp" "$R"
fi
echo "2. retour arrière : $(wc -l < "$R") lignes"
psql "$DB" -X -q -v ON_ERROR_STOP=1 -x -f sql/droits-api.sql
echo FIN
