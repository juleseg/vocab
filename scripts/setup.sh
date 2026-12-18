#!/bin/sh
# Prépare /vocab (dossier hôte /mnt/MainPool/apps/vocab) : dossiers, secrets (créés UNE fois, jamais écrasés),
# config.js du site. À lancer dans l'app « vocab-outils » :  sh /vocab/deploy/scripts/setup.sh
set -eu
V=/vocab
SITE_HOST=${SITE_HOST:-vocab.nuagepean.fr}
API_HOST=${API_HOST:-vocab-api.nuagepean.fr}
WEB_PORT=${WEB_PORT:-8095}
DB_HOST_PORT=${DB_HOST_PORT:-54329}

mkdir -p $V/secrets $V/db/data $V/storage $V/site $V/dumps
chmod 700 $V/secrets $V/dumps

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
rnd() { openssl rand -hex "$1"; }
jwt() { # jwt <secret> <role>
  now=$(date +%s); exp=$((now + 10*365*24*3600))
  h=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
  p=$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$2" "$now" "$exp" | b64url)
  s=$(printf '%s.%s' "$h" "$p" | openssl dgst -sha256 -hmac "$1" -binary | b64url)
  printf '%s.%s.%s' "$h" "$p" "$s"
}

ENV=$V/secrets/.env
if [ ! -s "$ENV" ]; then
  echo "Création des secrets ($ENV)"
  JWT_SECRET=$(rnd 32)
  K=$(mktemp); openssl ecparam -name prime256v1 -genkey -noout -out "$K"
  VAPID_PRIVATE_KEY=$(openssl ec -in "$K" -outform DER 2>/dev/null | tail -c +8 | head -c 32 | b64url)
  VAPID_PUBLIC_KEY=$(openssl ec -in "$K" -pubout -outform DER 2>/dev/null | tail -c 65 | b64url)
  rm -f "$K"
  umask 077
  cat > "$ENV" <<EOF
VOCAB_DIR=/mnt/MainPool/apps/vocab
SITE_HOST=$SITE_HOST
API_HOST=$API_HOST
SITE_URL=https://$SITE_HOST
API_URL=https://$API_HOST
WEB_PORT=$WEB_PORT
DB_HOST_PORT=$DB_HOST_PORT
POSTGRES_PASSWORD=$(rnd 24)
JWT_SECRET=$JWT_SECRET
JWT_EXPIRY=3600
ANON_KEY=$(jwt "$JWT_SECRET" anon)
SERVICE_ROLE_KEY=$(jwt "$JWT_SECRET" service_role)
VAPID_PUBLIC_KEY=$VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY=$VAPID_PRIVATE_KEY
VAPID_SUBJECT=mailto:admin@nuagepean.fr
PUSH_CRON_SECRET=$(rnd 24)
EOF
else
  echo "Secrets déjà présents : gardés tels quels."
fi
chmod 600 "$ENV"

. "$ENV"
cat > $V/secrets/config.js <<EOF
// Configuration Supabase (auto-hébergé sur le TrueNAS) — clé publique seulement.
window.APP_CONFIG = {
  SUPABASE_URL: "$API_URL",
  SUPABASE_ANON_KEY: "$ANON_KEY"
};
EOF
chmod 644 $V/secrets/config.js
echo "OK : site https://$SITE_HOST , API https://$API_HOST , port web $WEB_PORT"
