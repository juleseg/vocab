#!/bin/bash
# Sauvegarde quotidienne de la base Vocab (service db-backup) : 03:30 heure de Paris, 14 dernières gardées.
# Étape 101 : note le résultat pour le journal du dashboard (jamais bloquant ; sans sql/etape101.sql : rien).
journal() { psql -h db -U supabase_admin -d postgres -X -q -v ON_ERROR_STOP=1 -v l="$1" -v m="$2" >/dev/null 2>&1 <<'SQL' || true
select public.journal_svc_add(:'l', 'sauvegarde', :'m');
SQL
}
mkdir -p /dumps/daily
while true; do
  if [ "$(date +%H%M)" = "0330" ]; then
    f=/dumps/daily/vocab-$(date +%Y%m%d).dump
    if pg_dump -h db -U supabase_admin -d postgres -Fc -f "$f.tmp"; then
      mv "$f.tmp" "$f"
      echo "sauvegarde $f"
      journal info "Sauvegarde quotidienne de la base faite : $(( $(stat -c %s "$f") / 1048576 )) Mo"
      # garde les 14 plus récentes
      ls -1t /dumps/daily/vocab-*.dump | tail -n +15 | while read -r old; do rm -f -- "$old"; done
    else
      rm -f "$f.tmp"
      journal error "Sauvegarde quotidienne de la base ratée"
    fi
    sleep 61
  fi
  sleep 30
done
