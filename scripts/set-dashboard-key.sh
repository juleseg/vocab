#!/bin/bash
# Enregistre la clé d'API de Vocab (dashboard > Administration > Applis > Vocab > Clé d'API) dans /vocab/secrets/.env,
# sous DASHBOARD_API_KEY, puis relance les fonctions et envoie la file du journal. La clé n'est jamais affichée ni écrite
# dans git. À lancer dans l'app « vocab-outils » :  bash /vocab/deploy/scripts/set-dashboard-key.sh
set -euo pipefail
ENV=${ENV_FILE:-/vocab/secrets/.env}
[ -f "$ENV" ] || { echo "Fichier $ENV introuvable."; exit 1; }
read -rsp "Clé d'API de Vocab (commence par nk_, elle reste invisible) : " K; echo
K=$(printf '%s' "$K" | tr -d '[:space:]'); K=${K#Bearer}
[[ "$K" =~ ^nk_[A-Za-z0-9_-]{20,}$ ]] || { echo "Refusé : ce n'est pas une clé nk_…  Rien n'a changé."; exit 1; }
T=$(mktemp "$ENV.XXXXXX")
grep -v '^DASHBOARD_API_KEY=' "$ENV" > "$T" || true
[ -z "$(tail -c1 "$T")" ] || echo >> "$T"
printf 'DASHBOARD_API_KEY=%s\n' "$K" >> "$T"
unset K
chmod 600 "$T"; mv "$T" "$ENV"
echo "OK : clé enregistrée. Relance des fonctions et envoi du journal (environ 1 minute)…"
[ -n "${ENV_FILE:-}" ] || exec bash /vocab/deploy/scripts/installer-etape101.sh
