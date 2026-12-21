#!/bin/bash
# Étape 99 — vérifie sur le NAS chaque fonction pour le dashboard avec un VRAI appel HTTP en JWT admin
# (HS256 signé avec JWT_SECRET, comme le dashboard), par https://vocab-api.nuagepean.fr.
# Usage (app vocab-outils → Shell) : bash /vocab/deploy/scripts/verif-etape99.sh
# Lecture seule sur les vrais comptes. Les écritures (copie, envoi de modèle, import) se font sur 2 comptes de test
# créés ici (zz-test99-a, zz-test99-b) puis supprimés à la fin. Aucun secret ni contenu de carte n'est affiché.
set -u
. /vocab/secrets/.env
API=${API_URL:-https://vocab-api.nuagepean.fr}
PSQL="psql postgresql://supabase_admin@127.0.0.1:$DB_HOST_PORT/postgres -X -q -At -v ON_ERROR_STOP=1"
export PGPASSWORD=$POSTGRES_PASSWORD
b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
ADM=$($PSQL -c "select user_id from public.admins limit 1")
now=$(date +%s)
H=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
P=$(printf '{"sub":"%s","role":"authenticated","aud":"authenticated","iat":%s,"exp":%s}' "$ADM" "$now" $((now + 600)) | b64url)
JWT="$H.$P.$(printf '%s.%s' "$H" "$P" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | b64url)"
OUT=/tmp/v99.json
# rpc <nom> <json> → code HTTP ; réponse dans $OUT
rpc() { local d="${2:-}"; [ -z "$d" ] && d='{}'
  curl -s -o $OUT -w '%{http_code}' -X POST "$API/rest/v1/rpc/$1" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" \
  -H "x-app-version: 9999" -H "Content-Type: application/json" --data-binary "$d"; }
ok=0; ko=0
check() { # check <libellé> <code> <code attendu> <résumé jq>
  local s; s=$(jq -c "$4" $OUT 2>/dev/null | cut -c1-220)
  if [[ "$2" =~ ^($3)$ ]]; then ok=$((ok+1)); echo "OK    $1 → $s"; else ko=$((ko+1)); echo "ÉCHEC $1 (HTTP $2) → $(cut -c1-300 $OUT)"; fi
}
echo "== Étape 99 : appels en JWT admin (sub ${ADM:0:8}…) sur $API"

# --- comptes de test ---
A=$(cat /proc/sys/kernel/random/uuid); B=$(cat /proc/sys/kernel/random/uuid)
$PSQL <<SQL
insert into auth.users (id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at)
values ('$A', 'authenticated', 'authenticated', 'zz-test99-a@invalid.test', '{"identifiant":"zz-test99-a"}', '{}', now(), now(), now()),
       ('$B', 'authenticated', 'authenticated', 'zz-test99-b@invalid.test', '{"identifiant":"zz-test99-b"}', '{}', now(), now(), now());
SQL
cleanup() { $PSQL -c "delete from auth.users where id in ('$A', '$B')" >/dev/null && echo "== comptes de test supprimés"; }
trap cleanup EXIT

# 1
c=$(rpc admin_log '{"p_kind":"admin_test99","p_data":{"via":"verif-etape99"}}'); check "1  admin_log" $c '200|204' '.'
c=$(rpc admin_log '{"p_kind":"test","p_data":{}}'); check "1  admin_log kind refusé" $c 400 '.hint'
# 4 (listes de l'admin, lecture seule)
c=$(rpc admin_account_items "{\"p_user\":\"$ADM\"}"); check "4  admin_account_items (admin)" $c 200 '{folders:(.folders|length), lists:(.lists|length), cards:([.folders[].lists[].cards]+[.lists[].cards]|add)}'
L1=$(jq -r '[.folders[].lists[], .lists[]] | map(select(.cards > 0 and (.shared|not))) | sort_by(.cards) | .[0].id // empty' $OUT)
F1=$(jq -r '[.folders[] | select((.lists|length) > 0)] | sort_by([.lists[].cards]|add) | .[0].id // empty' $OUT)
# 7, 8
c=$(rpc admin_account_content "{\"p_user\":\"$ADM\",\"p_tz\":\"Europe/Paris\"}"); check "7  admin_account_content (admin)" $c 200 '{folders,lists,cards,to_complete,to_validate,shared_lists,by_lang,most_failed:(.most_failed|length),conj_failed:(.conj_failed|length),stuck:.stuck_total}'
c=$(rpc admin_account_list "{\"p_user\":\"$ADM\",\"p_list\":\"$L1\"}"); check "8  admin_account_list (admin, 1 liste)" $c 200 '{list:.list.langs, cards:(.cards|length), keys:(.cards[0]|keys)}'
# 2 (export admin : taille seulement)
c=$(rpc admin_account_export "{\"p_user\":\"$ADM\"}"); check "2  admin_account_export (admin)" $c 200 '{keys:(keys|length), version, cards:(.cards|length), lists:(.lists|length)}'
# 5 copie admin → A (une liste), puis un dossier
c=$(rpc admin_account_copy "{\"p_from\":\"$ADM\",\"p_to\":\"$A\",\"p_folders\":[],\"p_lists\":[\"$L1\"]}"); check "5  admin_account_copy (1 liste → test A)" $c 200 '.'
c=$(rpc admin_account_copy "{\"p_from\":\"$ADM\",\"p_to\":\"$A\",\"p_folders\":[\"$F1\"],\"p_lists\":[]}"); check "5  admin_account_copy (1 dossier → test A)" $c 200 '.'
c=$(rpc admin_account_items "{\"p_user\":\"$A\"}"); check "4  admin_account_items (test A)" $c 200 '{folders:[.folders[]|{name,lists:(.lists|length)}], lists:[.lists[]|{name,cards}]}'
# 2, 3 export A → import B ; ré-import identique
c=$(rpc admin_account_export "{\"p_user\":\"$A\"}"); check "2  admin_account_export (test A)" $c 200 '{cards:(.cards|length), boxes:([.cards[].box]|unique), images:([.cards[]|select(.image)]|length)}'
jq -c "{p_user:\"$B\", p_file:.}" $OUT > /tmp/v99-imp.json
c=$(rpc admin_account_import "@/tmp/v99-imp.json"); check "3  admin_account_import (fichier de A → test B)" $c 200 '.'
c=$(rpc admin_account_import "@/tmp/v99-imp.json"); check "3  admin_account_import (même fichier, rien à écrire)" $c 200 '.'
c=$(rpc admin_account_import "{\"p_user\":\"$B\",\"p_file\":{\"x\":1}}"); check "3  admin_account_import fichier invalide" $c 400 '.hint'
# 6 modèle : marque la liste L1 (si pas déjà marquée), envoie à A et B, renvoie (déjà reçu), retire la marque
MARKED=$($PSQL -c "select count(*) from public.template_marks where owner = '$ADM' and kind = 'list' and item_id = '$L1'")
[ "$MARKED" = 0 ] && rpc admin_template_mark "{\"p_kind\":\"list\",\"p_item\":\"$L1\",\"p_name\":\"verif 99\",\"p_on\":true}" >/dev/null
c=$(rpc admin_template_send "{\"p_kind\":\"list\",\"p_item\":\"$L1\",\"p_users\":[\"$A\",\"$B\"],\"p_folder\":\"Modèles test\"}"); check "6  admin_template_send (A, B)" $c 200 '[.rows[]|{identifiant,status,new_cards,error}]'
c=$(rpc admin_template_send "{\"p_kind\":\"list\",\"p_item\":\"$L1\",\"p_users\":[\"$A\"],\"p_folder\":\"Modèles test\"}"); check "6  admin_template_send (déjà reçu)" $c 200 '[.rows[]|{identifiant,status,new_cards}]'
[ "$MARKED" = 0 ] && rpc admin_template_mark "{\"p_kind\":\"list\",\"p_item\":\"$L1\",\"p_name\":\"verif 99\",\"p_on\":false}" >/dev/null
# 9 modèles et ciblages
c=$(rpc admin_push_templates); check "9  admin_push_templates" $c 200 '{n:length, builtin:([.[]|select(.builtin)]|length), keys:(.[0]|keys)}'
c=$(rpc admin_push_template_save '{"p_id":null,"p":{"name":"verif 99","category":"reminders","screen":"review","image":null,"title":{"fr":"Test"},"body":{"fr":"Corps"}}}'); check "9  admin_push_template_save (nouveau)" $c 200 '{name,category,screen,title}'
TID=$(jq -r .id $OUT)
c=$(rpc admin_push_template_save "{\"p_id\":\"$TID\",\"p\":{\"name\":\"verif 99 bis\",\"category\":\"streak\",\"screen\":\"home\",\"title\":{\"ko\":\"테스트\"},\"body\":{}}}"); check "9  admin_push_template_save (modifié)" $c 200 '{name,category,title}'
BID=$($PSQL -c "select id from public.notification_templates where builtin is not null limit 1")
c=$(rpc admin_push_template_save "{\"p_id\":\"$BID\",\"p\":{\"name\":\"x\",\"title\":{\"fr\":\"x\"}}}"); check "9  admin_push_template_save (fourni : refusé)" $c 400 '.hint'
c=$(rpc admin_push_template_delete "{\"p_id\":\"$TID\"}"); check "9  admin_push_template_delete" $c 200 '.'
c=$(rpc admin_push_segments); check "9  admin_push_segments" $c 200 '{n:length, keys:(.[0]|keys)}'
c=$(rpc admin_push_segment_save '{"p_id":null,"p_name":"verif 99","p_filter":{"streak_min":3}}'); check "9  admin_push_segment_save (nouveau)" $c 200 '{name,filter}'
SID=$(jq -r .id $OUT)
c=$(rpc admin_push_segment_save "{\"p_id\":\"$SID\",\"p_name\":\"verif 99 bis\",\"p_filter\":{\"ui_lang\":\"ko\"}}"); check "9  admin_push_segment_save (modifié)" $c 200 '{name,filter}'
c=$(rpc admin_push_segment_delete "{\"p_id\":\"$SID\"}"); check "9  admin_push_segment_delete" $c 200 '.'
# 10 image : plan + copie Storage réelle (d'un fichier common/ existant vers un nom temporaire, puis suppression)
IMG=$($PSQL -c "select id from public.dict_images where status = 'pending' limit 1")
if [ -n "$IMG" ]; then c=$(rpc admin_dict_image_plan "{\"p_id\":\"$IMG\"}"); check "10 admin_dict_image_plan (proposition en attente)" $c 200 '{bucket, from:(.from|split("/")|.[0][0:8]), to:(.to|split("/")|.[0:2]|join("/"))}'
else c=$(rpc admin_dict_image_plan '{"p_id":"00000000-0000-0000-0000-000000000000"}'); check "10 admin_dict_image_plan (aucune en attente : img_done)" $c 400 '.hint'; fi
SRC=$($PSQL -c "select name from storage.objects where bucket_id = 'card-images' and name like 'common/%' limit 1")
if [ -n "$SRC" ]; then
  DST="$(dirname "$SRC")/verif99$(date +%s).${SRC##*.}"
  c=$(curl -s -o $OUT -w '%{http_code}' -X POST "$API/storage/v1/object/copy" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" \
      -d "{\"bucketId\":\"card-images\",\"sourceKey\":\"$SRC\",\"destinationKey\":\"$DST\"}"); check "10 Storage copy en JWT admin (common/ → common/)" $c 200 '.'
  c=$(curl -s -o $OUT -w '%{http_code}' -X DELETE "$API/storage/v1/object/card-images" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" \
      -d "{\"prefixes\":[\"$DST\"]}"); check "10 Storage suppression de la copie" $c 200 'length'
else echo "--    pas de fichier common/ pour tester la copie Storage"; fi
# 11
c=$(rpc admin_msg_target '{"p_filter":{"all":true}}'); check "11 admin_msg_target {all:true}" $c 200 '{count}'
N_ALL=$(jq .count $OUT); c=$(rpc admin_msg_target '{"p_filter":{}}'); echo "      même nombre qu'avec {} : $([ "$(jq .count $OUT)" = "$N_ALL" ] && echo oui || echo NON)"
# 12 fonction backup : extract
FILE=$($PSQL -c "select file_name from public.backups where status = 'ok' order by created_at desc limit 1")
if [ -n "$FILE" ]; then
  c=$(curl -s -o $OUT -w '%{http_code}' -X POST "$API/functions/v1/backup" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" -d "{\"action\":\"extract\",\"file\":\"$FILE\"}")
  check "12 backup extract (liste des comptes de $FILE)" $c 200 '{accounts:(.accounts|length)}'
  c=$(curl -s -o $OUT -w '%{http_code}' -X POST "$API/functions/v1/backup" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" -d "{\"action\":\"extract\",\"file\":\"$FILE\",\"user_id\":\"$ADM\"}")
  check "12 backup extract (compte admin)" $c 200 '{keys:(keys|length), cards:(.cards|length), lists:(.lists|length)}'
else echo "--    aucune sauvegarde de l'appli (table backups) pour tester extract"; fi
c=$(curl -s -o $OUT -w '%{http_code}' "$API/functions/v1/backup" -H "apikey: $ANON_KEY"); check "12 backup GET (version)" $c 200 '.'
# 14
echo "      cron : $($PSQL -c "select jobname || ' ' || schedule || ' actif=' || active from cron.job where jobname = 'vocab-cleanup-daily'")"
# 15 RPC des étapes 88 et 94, aller-retour programmés / règles
echo "      étapes 88/94 : $($PSQL -c "select string_agg(n || '=' || (to_regproc('public.' || n) is not null)::text, ' ') from unnest(array['admin_min_version_get','admin_min_version_preview','admin_min_version_set','app_version_ok','install_required_get','admin_install_required_set','admin_release_mandatory','admin_release_announce']) n")"
c=$(rpc admin_min_version_get); check "15 admin_min_version_get" $c 200 '{min,latest}'
c=$(rpc install_required_get); check "15 install_required_get" $c 200 '.'
c=$(rpc admin_push_rules); check "15 admin_push_rules" $c 200 'length'
RULE=$(jq -c '.[0]' $OUT); RKEY=$(jq -r '.[0].key' $OUT)
c=$(rpc admin_push_rule_save "{\"p_key\":\"$RKEY\",\"p\":$RULE}"); check "15 admin_push_rule_save (objet relu, inchangé)" $c 200 '{key,active,send_time}'
c=$(rpc admin_push_schedule_save '{"p_id":null,"p":{"name":"verif 99","title":{"fr":"T"},"body":{"fr":"B"},"category":"reminders","screen":"home","start_date":"2030-01-07","send_time":"09:30","repeat":"weekly","weekdays":[1,3],"tz_mode":"local","tz":"Europe/Paris","filter":{"streak_min":2}}}')
check "15 admin_push_schedule_save (nouveau, en pause ensuite)" $c 200 '{name,repeat,weekdays,send_time}'
PID=$(jq -r .id $OUT); rpc admin_push_schedule_status "{\"p_id\":\"$PID\",\"p_active\":false}" >/dev/null
c=$(rpc admin_push_schedules); SCH=$(jq -c ".[]|select(.id==\"$PID\")|.name=\"verif 99 relu\"" $OUT)
c=$(rpc admin_push_schedule_save "{\"p_id\":\"$PID\",\"p\":$SCH}"); check "15 admin_push_schedule_save (objet relu de admin_push_schedules)" $c 200 '{name,repeat,weekdays,send_time,status}'
c=$(rpc admin_push_schedule_delete "{\"p_id\":\"$PID\"}"); check "15 admin_push_schedule_delete" $c 200 '.'
# droits : anon refusé
c=$(curl -s -o $OUT -w '%{http_code}' -X POST "$API/rest/v1/rpc/admin_account_items" -H "apikey: $ANON_KEY" -H "Content-Type: application/json" -d "{\"p_user\":\"$ADM\"}")
check "droits : anon refusé" $c 401 '.message'
echo "== $ok OK, $ko ÉCHEC"
rm -f $OUT /tmp/v99-imp.json
