#!/bin/sh
# Enregistre le mot de passe d'application Gmail (compte nuagepean@gmail.com, nom « Vocab ») dans /vocab/secrets/.env,
# sous SMTP_PASS. Il n'est jamais affiché ni écrit dans git. À lancer dans l'app « vocab-outils » :
#   sh /vocab/deploy/scripts/set-smtp.sh
set -eu
ENV=/vocab/secrets/.env
[ -f "$ENV" ] || { echo "Fichier $ENV introuvable."; exit 1; }
printf "Mot de passe d'application Gmail (16 lettres, les espaces sont retirées) : "
stty -echo 2>/dev/null || true
read -r P
stty echo 2>/dev/null || true
echo
P=$(printf '%s' "$P" | tr -d ' ')
if ! printf '%s' "$P" | grep -Eq '^[A-Za-z]{16}$'; then echo "Refusé : il faut 16 lettres. Rien n'a changé."; exit 1; fi
T=$(mktemp "$ENV.XXXXXX")
grep -v '^SMTP_PASS=' "$ENV" > "$T" || true
printf 'SMTP_PASS=%s\n' "$P" >> "$T"
chmod 600 "$T"; mv "$T" "$ENV"
echo "OK : SMTP_PASS enregistré dans $ENV (pris en compte au prochain redémarrage de la pile)."
