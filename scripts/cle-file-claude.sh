#!/bin/sh
# Fabrique la clé de la tâche « File d'attente Claude » : un jeton signé avec JWT_SECRET, au rôle limité « claude_file »
# (voir sql/file-claude.sql : seulement les fonctions de la file, aucune table).
#
# À lancer par Jules dans l'app TrueNAS « vocab-outils » (Applications → vocab-outils → Shell) :
#   sh /vocab/deploy/scripts/cle-file-claude.sh
# La clé s'affiche UNE fois, à copier dans les secrets réseau de l'environnement Claude « Vocab TrueNAS ».
# Elle n'est écrite nulle part (ni git, ni fichier, ni journaux). Relançable (l'ancienne clé reste valable).
# Pour couper l'accès : voir l'en-tête de sql/file-claude.sql.
set -eu
ENV=/vocab/secrets/.env
[ -f "$ENV" ] || { echo "Fichier $ENV introuvable."; exit 1; }
val() { grep -E "^$1=" "$ENV" | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
JWT_SECRET=$(val JWT_SECRET); API_HOST=$(val API_HOST); WEB_PORT=$(val WEB_PORT)
[ -n "$JWT_SECRET" ] && [ -n "$API_HOST" ] && [ -n "$WEB_PORT" ] || { echo "JWT_SECRET, API_HOST ou WEB_PORT manque dans $ENV."; exit 1; }

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
now=$(date +%s); exp=$((now + 10*365*24*3600))
h=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
p=$(printf '{"role":"claude_file","iss":"vocab","iat":%s,"exp":%s}' "$now" "$exp" | b64url)
s=$(printf '%s.%s' "$h" "$p" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | b64url)
KEY="$h.$p.$s"

# Essai sans effet (recherche d'un mot dans le dictionnaire commun) avant d'afficher la clé.
umask 077
H=$(mktemp); trap 'rm -f "$H"' EXIT INT TERM
printf 'Host: %s\nAuthorization: Bearer %s\nContent-Type: application/json\nx-app-version: 9999\n' "$API_HOST" "$KEY" > "$H"
CODE=$(curl -sS -o /dev/null -w '%{http_code}' -H "@$H" -d '{"p_lang":"fr","p_words":"chat"}' \
  "http://127.0.0.1:$WEB_PORT/rest/v1/rpc/claude_dict_lookup" || echo 000)
[ "$CODE" = 200 ] || { echo "L'API refuse la clé ($CODE). sql/file-claude.sql est-il appliqué ? Rien n'est affiché."; exit 1; }

echo "Clé vérifiée. Ligne à copier en entier (avec le mot Bearer), à ne coller QUE dans le secret réseau :"
echo
echo "Bearer $KEY"
echo
echo "Ensuite, tape : clear"
