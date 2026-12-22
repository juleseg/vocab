#!/bin/bash
# Copie de la base Supabase (cloud) vers la base du TrueNAS. La base cloud est seulement LUE, jamais modifiée.
# À lancer dans l'app « vocab-outils » :
#   bash /vocab/deploy/scripts/migrate.sh dump      # sauvegarde complète + exports (demande le mot de passe de la base cloud)
#   bash /vocab/deploy/scripts/migrate.sh restore   # charge les exports dans la base du TrueNAS (base neuve)
#   bash /vocab/deploy/scripts/migrate.sh files     # copie les fichiers (images, sauvegardes) — demande la clé secrète cloud
#   bash /vocab/deploy/scripts/migrate.sh verify    # compare le nombre de lignes cloud / TrueNAS
set -euo pipefail
V=/vocab
. $V/secrets/.env
SRC_REF=qjeftqizorvgtislelcy
SRC_HOST=${SRC_HOST:-aws-0-eu-west-1.pooler.supabase.com}
SRC_URL_API=https://$SRC_REF.supabase.co
D=$V/dumps/migration
mkdir -p $D
DST="postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres"
dst() { PGPASSWORD=$POSTGRES_PASSWORD psql "$DST" -X -q "$@"; }

ask_src() {
  if [ -n "${SRC:-}" ]; then return; fi
  if [ -z "${SRC_PW:-}" ]; then read -r -s -p "Mot de passe de la base Supabase cloud : " SRC_PW; echo; fi
  export SRC="postgresql://postgres.$SRC_REF@$SRC_HOST:5432/postgres?sslmode=require"
}
src() { PGPASSWORD=${SRC_PW:-} psql "$SRC" -X -q "$@"; }
urlenc() { local s="$1" o="" c i; for ((i=0; i<${#s}; i++)); do c=${s:i:1}; case "$c" in [a-zA-Z0-9.~_/-]) o+="$c";; *) o+=$(printf '%%%02X' "'$c");; esac; done; printf '%s' "$o"; }

COUNT_SQL="select table_schema||'.'||table_name||' '||(xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
 from information_schema.tables where table_type='BASE TABLE' and (table_schema='public' or (table_schema||'.'||table_name) in ('auth.users','auth.identities','storage.buckets','storage.objects')) order by 1"
JSON_TABLES="auth.users auth.identities storage.buckets storage.objects"

case "${1:-}" in
dump)
  ask_src
  TS=$(date -u +%Y%m%d-%H%M%S)
  echo "1/5 Sauvegarde complète de la base cloud (format pg_dump -Fc)…"
  PGPASSWORD=${SRC_PW:-} pg_dump "$SRC" -Fc -f $V/dumps/cloud-full-$TS.dump 2>$D/full-dump.log || {
    echo "  (sauvegarde de toutes les schémas refusée, voir full-dump.log : sauvegarde de public + auth + storage)"
    PGPASSWORD=${SRC_PW:-} pg_dump "$SRC" -Fc -n public -n auth -n storage -f $V/dumps/cloud-full-$TS.dump; }
  echo "2/5 Schéma public…"
  PGPASSWORD=${SRC_PW:-} pg_dump "$SRC" --schema-only -n public --no-publications --no-subscriptions -f $D/public-schema.sql
  echo "3/5 Données public…"
  PGPASSWORD=${SRC_PW:-} pg_dump "$SRC" --data-only -n public -f $D/public-data.sql
  echo "4/5 Comptes et fichiers (auth, storage)…"
  for t in $JSON_TABLES; do src -c "\copy (select row_to_json(x) from $t x) to '$D/$t.jsonl'"; done
  src -At -c "select format('create policy %I on %I.%I as %s for %s to %s%s%s;', policyname, schemaname, tablename, permissive, cmd,
      array_to_string(roles, ', '), coalesce(' using ('||qual||')',''), coalesce(' with check ('||with_check||')',''))
      from pg_policies where schemaname='storage'" > $D/storage-policies.sql
  echo "5/5 Comptage…"
  src -At -c "$COUNT_SQL" > $D/counts-cloud.txt
  date -u +%FT%TZ > $D/dumped-at.txt
  ls -la $V/dumps $D
  echo "Export terminé ($(cat $D/dumped-at.txt))."
  ;;

restore)
  echo "Extensions…"
  dst -v ON_ERROR_STOP=1 -c "create extension if not exists pg_net with schema extensions; create extension if not exists pg_cron;"
  echo "Schéma public…"
  dst -f $D/public-schema.sql > $D/restore-schema.log 2>&1 || true
  grep -E "ERROR|FATAL" $D/restore-schema.log || echo "  (aucune erreur)"
  echo "Comptes et fichiers (colonnes communes seulement)…"
  dst -v ON_ERROR_STOP=1 <<'SQL'
create schema if not exists mig;
create or replace function mig.load(tbl text) returns bigint language plpgsql as $f$
declare cols text; n bigint;
begin
  select string_agg(quote_ident(a.attname), ',' order by a.attnum) into cols
    from pg_attribute a
   where a.attrelid = tbl::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
     and exists (select 1 from mig.stage s where s.t = tbl and s.d ? a.attname);
  execute format('insert into %s (%s) select %s from mig.stage s, jsonb_populate_record(null::%s, s.d) r where s.t = %L',
                 tbl, cols, (select string_agg('r.'||c, ',') from unnest(string_to_array(cols, ',')) c), tbl, tbl);
  get diagnostics n = row_count;
  return n;
end $f$;
create table if not exists mig.stage (t text, d jsonb);
truncate mig.stage;
SQL
  for t in $JSON_TABLES; do
    dst -v ON_ERROR_STOP=1 -c "create temp table j(d text)" -c "\copy j from '$D/$t.jsonl'" -c "insert into mig.stage select '$t', d::jsonb from j"
  done
  PGOPTIONS='-c session_replication_role=replica' dst -v ON_ERROR_STOP=1 -At <<'SQL'
begin;
delete from storage.objects; delete from storage.buckets;
select 'auth.users', mig.load('auth.users');
select 'auth.identities', mig.load('auth.identities');
update auth.users set confirmation_token = coalesce(confirmation_token, ''), recovery_token = coalesce(recovery_token, ''),
  email_change_token_new = coalesce(email_change_token_new, ''), email_change = coalesce(email_change, ''),
  email_change_token_current = coalesce(email_change_token_current, ''), phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''), reauthentication_token = coalesce(reauthentication_token, '');
select 'storage.buckets', mig.load('storage.buckets');
select 'storage.objects', mig.load('storage.objects');
commit;
SQL
  echo "Données public…"
  PGOPTIONS='-c session_replication_role=replica' dst -v ON_ERROR_STOP=1 -f $D/public-data.sql > $D/restore-data.log 2>&1 \
    || { tail -20 $D/restore-data.log; exit 1; }
  echo "Règles des fichiers, déclencheur des comptes, coffre-fort, tâches planifiées…"
  dst -f $D/storage-policies.sql > $D/restore-policies.log 2>&1 || true
  grep -E "ERROR" $D/restore-policies.log || echo "  (aucune erreur)"
  dst -v ON_ERROR_STOP=1 -v cron_secret="$PUSH_CRON_SECRET" <<'SQL'
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
delete from vault.secrets where name in ('PUSH_CRON_SECRET','PUSH_FN_URL','BACKUP_FN_URL');
select vault.create_secret(:'cron_secret', 'PUSH_CRON_SECRET');
select vault.create_secret('http://web:8000/functions/v1/send-push', 'PUSH_FN_URL');
select vault.create_secret('http://web:8000/functions/v1/backup', 'BACKUP_FN_URL');
select cron.unschedule(jobname) from cron.job where jobname in ('vocab-push-tick','vocab-backup-weekly');
select cron.schedule('vocab-push-tick', '*/15 * * * *', 'select public.push_cron_call();');
select cron.schedule('vocab-backup-weekly', '0 18 * * 0', 'select public.backup_cron_call();');
select cron.schedule('vocab-cron-menage', '0 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);
notify pgrst, 'reload schema';
SQL
  echo "Droits de l'API (pg_dump ne garde pas les droits retirés à anon et authenticated)…"
  dst -v ON_ERROR_STOP=1 -x -f "$(dirname "$0")/../sql/droits-api.sql"
  echo "Restauration terminée."
  ;;

files)
  if [ -z "${SRC_KEY:-}" ]; then read -r -s -p "Clé secrète (service_role ou sb_secret_…) du Supabase cloud : " SRC_KEY; echo; fi
  dst -At -F $'\t' -c "select bucket_id, name, coalesce(metadata->>'mimetype','application/octet-stream') from storage.objects order by 1,2" > $D/objects.tsv
  n=0; bad=0
  while IFS=$'\t' read -r b name mime; do
    enc=$(urlenc "$name")
    tmp=$(mktemp)
    if curl -fsS -o "$tmp" -H "apikey: $SRC_KEY" -H "Authorization: Bearer $SRC_KEY" "$SRC_URL_API/storage/v1/object/authenticated/$b/$enc" \
       && curl -fsS -o /dev/null -X POST -H "Host: $API_HOST" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H "x-upsert: true" \
            -H "Content-Type: $mime" --data-binary "@$tmp" "http://127.0.0.1:$WEB_PORT/storage/v1/object/$b/$enc"; then
      n=$((n+1))
    else bad=$((bad+1)); echo "ÉCHEC : $b/$name"; fi
    rm -f "$tmp"
  done < $D/objects.tsv
  # Remet propriétaire et dates d'origine (l'envoi ci-dessus les a remplacés).
  dst -v ON_ERROR_STOP=1 -c "update storage.objects o set owner = r.owner, owner_id = r.owner_id, created_at = r.created_at, user_metadata = r.user_metadata
      from mig.stage s, jsonb_populate_record(null::storage.objects, s.d) r where s.t = 'storage.objects' and r.bucket_id = o.bucket_id and r.name = o.name;"
  echo "Fichiers copiés : $n, échecs : $bad"
  ;;

verify)
  dst -At -c "$COUNT_SQL" > $D/counts-truenas.txt
  if diff $D/counts-cloud.txt $D/counts-truenas.txt; then echo "IDENTIQUE : $(wc -l < $D/counts-cloud.txt) tables, mêmes nombres de lignes."; else echo "DIFFÉRENCES ci-dessus (< cloud, > TrueNAS)."; fi
  ;;
all)
  # Tout d'un coup : demande les deux secrets au début (rien n'est affiché ni enregistré), puis copie complète.
  read -r -s -p "Mot de passe de la base Supabase cloud : " SRC_PW; echo
  read -r -s -p "Clé secrète (sb_secret_… ou service_role) du Supabase cloud : " SRC_KEY; echo
  export SRC_PW SRC_KEY
  for step in dump restore files verify; do echo "===== $step ====="; bash "$0" $step 2>&1 | tee -a $D/all.log; [ "${PIPESTATUS[0]}" = 0 ] || { echo "ARRÊT à l'étape $step"; exit 1; }; done
  echo "===== COPIE TERMINÉE ====="
  ;;
*) echo "usage: migrate.sh all|dump|restore|files|verify"; exit 1;;
esac
