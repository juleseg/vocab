#!/bin/bash
# Sauvegarde quotidienne de la base Vocab (service db-backup) : 03:30 heure de Paris, 14 dernières gardées.
mkdir -p /dumps/daily
while true; do
  if [ "$(date +%H%M)" = "0330" ]; then
    f=/dumps/daily/vocab-$(date +%Y%m%d).dump
    if pg_dump -h db -U supabase_admin -d postgres -Fc -f "$f.tmp"; then
      mv "$f.tmp" "$f"
      echo "sauvegarde $f"
      # garde les 14 plus récentes
      ls -1t /dumps/daily/vocab-*.dump | tail -n +15 | while read -r old; do rm -f -- "$old"; done
    fi
    sleep 61
  fi
  sleep 30
done
