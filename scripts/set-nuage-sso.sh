#!/bin/sh
# Étape 98 : connexion unique par le dashboard nuagepean (https://dashboard.nuagepean.fr).
# Enregistre (ou met à jour) le fournisseur OIDC personnalisé « custom:nuagepean » dans GoTrue (service auth), par son
# API admin (POST/PUT /auth/v1/admin/custom-providers), avec la clé service. Le client_id et le secret viennent du
# dashboard (Administration > Applis > vocab > Connexion unique). Le secret n'est jamais affiché, ni écrit dans git,
# ni dans un fichier, ni dans les journaux : il passe seulement par un tube vers curl. GoTrue le garde dans sa base.
#
# À lancer dans l'app TrueNAS « vocab-outils » (Applications → vocab-outils → Shell) :
#   sh /vocab/deploy/scripts/set-nuage-sso.sh
# Relançable : met à jour le fournisseur s'il existe déjà (nouveau secret, par exemple).
# Sans changer d'identifiants : sh /vocab/deploy/scripts/set-nuage-sso.sh --status   (affiche ce qui est enregistré)
set -eu
ENV=/vocab/secrets/.env
[ -f "$ENV" ] || { echo "Fichier $ENV introuvable."; exit 1; }
command -v curl >/dev/null && command -v jq >/dev/null || { echo "curl et jq sont nécessaires (app vocab-outils)."; exit 1; }
# Lecture des seules variables utiles (sans exécuter tout le fichier).
val() { grep -E "^$1=" "$ENV" | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
API_HOST=$(val API_HOST); WEB_PORT=$(val WEB_PORT); API_URL=$(val API_URL); SERVICE_ROLE_KEY=$(val SERVICE_ROLE_KEY)
[ -n "$API_HOST" ] && [ -n "$WEB_PORT" ] && [ -n "$SERVICE_ROLE_KEY" ] || { echo "API_HOST, WEB_PORT ou SERVICE_ROLE_KEY manque dans $ENV."; exit 1; }

ID="custom:nuagepean"
ISSUER="https://dashboard.nuagepean.fr/api/auth"
BASE="http://127.0.0.1:$WEB_PORT/auth/v1/admin/custom-providers"   # passerelle web de la pile (pas besoin d'Internet)

# En-têtes avec la clé service : dans un fichier temporaire lisible par root seulement (jamais sur la ligne de commande).
umask 077
H=$(mktemp)
trap 'rm -f "$H"' EXIT INT TERM
printf 'Host: %s\napikey: %s\nAuthorization: Bearer %s\nContent-Type: application/json\n' "$API_HOST" "$SERVICE_ROLE_KEY" "$SERVICE_ROLE_KEY" > "$H"

show() {   # résumé sans secret (GoTrue ne renvoie jamais le secret)
  jq -r '"  identifiant : \(.identifier)\n  nom : \(.name)\n  client_id : \(.client_id)\n  issuer : \(.issuer)\n  scopes : \(.scopes|join(" "))\n  claims copiés : \(.custom_claims_allowlist|join(", "))\n  actif : \(.enabled)  ·  PKCE : \(.pkce_enabled)"' 2>/dev/null || cat
}

CODE=$(curl -sS -o /tmp/nuage-sso.$$ -w '%{http_code}' -H "@$H" "$BASE/$ID" || echo 000)
if [ "${1:-}" = "--status" ]; then
  case "$CODE" in
    200) echo "Fournisseur enregistré :"; show < /tmp/nuage-sso.$$ ;;
    404) echo "Aucun fournisseur $ID (ou fournisseurs personnalisés désactivés : GOTRUE_CUSTOM_OAUTH_ENABLED)."; cat /tmp/nuage-sso.$$; echo ;;
    *) echo "Réponse inattendue de GoTrue ($CODE) :"; cat /tmp/nuage-sso.$$; echo ;;
  esac
  rm -f /tmp/nuage-sso.$$
  exit 0
fi
case "$CODE" in
  200) METHOD=PUT; URL="$BASE/$ID"; echo "Le fournisseur $ID existe : il sera mis à jour." ;;
  404) METHOD=POST; URL="$BASE"; echo "Nouveau fournisseur $ID." ;;
  *) echo "GoTrue ne répond pas comme prévu ($CODE). La pile tourne-t-elle ? (docker compose ps)"; cat /tmp/nuage-sso.$$ 2>/dev/null; echo; rm -f /tmp/nuage-sso.$$; exit 1 ;;
esac
rm -f /tmp/nuage-sso.$$

printf "client_id (dashboard > Administration > Applis > vocab > Connexion unique) : "
read -r CID
CID=$(printf '%s' "$CID" | tr -d ' \r\t')
[ -n "$CID" ] || { echo "client_id vide. Rien n'a changé."; exit 1; }
printf "client_secret (rien ne s'affiche pendant la saisie) : "
stty -echo 2>/dev/null || true
read -r SEC
stty echo 2>/dev/null || true
echo
SEC=$(printf '%s' "$SEC" | tr -d ' \r\t')
[ -n "$SEC" ] || { echo "Secret vide. Rien n'a changé."; exit 1; }

# Corps JSON fabriqué par jq à partir de l'entrée standard (le secret n'apparaît dans aucun argument de commande).
OUT=$(printf '%s' "$SEC" | jq -Rs --arg cid "$CID" --arg id "$ID" --arg iss "$ISSUER" --arg m "$METHOD" '
  { client_id: $cid, client_secret: ., name: "nuagepean", issuer: $iss,
    scopes: ["openid", "profile", "email"],
    custom_claims_allowlist: ["nuage_role", "nuage_apps"],
    pkce_enabled: true, enabled: true }
  + (if $m == "POST" then { provider_type: "oidc", identifier: $id } else {} end)' \
  | curl -sS -X "$METHOD" -H "@$H" --data-binary @- -w '\n%{http_code}' "$URL" || echo "
000")
SEC=""
CODE=$(printf '%s' "$OUT" | tail -n 1)
BODY=$(printf '%s' "$OUT" | sed '$d')
case "$CODE" in
  200|201)
    echo "OK : fournisseur $ID enregistré."
    printf '%s' "$BODY" | show
    echo
    echo "URL de retour à déclarer dans le dashboard : ${API_URL:-https://$API_HOST}/auth/v1/callback"
    ;;
  *)
    echo "Refusé par GoTrue ($CODE) :"
    printf '%s\n' "$BODY" | jq -r '.msg // .message // .error_description // .' 2>/dev/null || printf '%s\n' "$BODY"
    echo "Rien n'a changé. Causes fréquentes : client_id faux, dashboard injoignable depuis le TrueNAS (découverte OIDC),"
    echo "ou nom dashboard.nuagepean.fr résolu en adresse locale (GoTrue refuse les adresses privées)."
    exit 1
    ;;
esac
