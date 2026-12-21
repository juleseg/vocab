-- =====================================================================
-- ÉTAPE 101 — Envoyer les événements utiles de Vocab au journal du dashboard nuagepean (demande D-vocab-5)
-- À lancer sur la base de Vocab (TrueNAS, conteneur db), en supabase_admin. Relançable sans danger, sans perte de données.
--
-- Principe : les événements sont notés dans une file (journal_queue) ; toutes les 5 minutes, pg_cron cherche les nouvelles
-- pannes, puis appelle la fonction edge « journal », qui envoie la file à POST /api/v1/journal du dashboard et la vide.
-- La clé du dashboard (DASHBOARD_API_KEY, secrets/.env) n'est connue que de la fonction edge : jamais dans la base.
-- Dashboard en panne : les événements attendent (3 jours au plus). Aucun déclencheur ne peut faire échouer l'action
-- qu'il note : toute erreur est avalée.
--
-- Événements (action : quand) :
--   sauvegarde       sauvegarde de l'appli finie (info) ou ratée (error) ; dump quotidien du NAS (scripts/daily-backup.sh)
--   erreur_cron      tâche pg_cron en échec (error, 1 par tâche et par heure au plus)
--   erreur_fonction  send-push ou backup en erreur (error, 1 par fonction et par heure au plus)
--   signalement      nouveau signalement de carte     idee  nouvelle idée     message  message à l'équipe
--   compte_cree, compte_bloque, compte_debloque, compte_supprime   (création : seulement quand l'e-mail est confirmé)
--   erreurs_appli    pic d'erreurs dans l'appli : plus de 10 en une heure (warn, un résumé par heure au plus)
-- Jamais dans un événement : texte d'un message ou d'une idée, contenu de carte, mot de passe, code, jeton, clé.
--
-- Pour tout arrêter : select cron.unschedule('vocab-journal');
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. File d'attente et repères (fermées : fonctions _svc seulement)
-- ---------------------------------------------------------------------
create table if not exists public.journal_queue (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  level      text not null check (level in ('info', 'warn', 'error')),
  action     text not null check (action ~ '^[a-z0-9_]{1,50}$'),
  message    text not null check (char_length(message) between 1 and 500),
  user_email text,
  details    jsonb not null default '{}'::jsonb,
  taken_at   timestamptz,
  tries      integer not null default 0
);
create table if not exists public.journal_state (
  key text primary key,
  at  timestamptz not null default now()
);
alter table public.journal_queue enable row level security;
alter table public.journal_state enable row level security;
revoke all on public.journal_queue, public.journal_state from public, anon, authenticated;
grant all on public.journal_queue, public.journal_state to service_role;

-- Repères au premier lancement : l'historique d'avant l'installation n'est pas envoyé.
insert into public.journal_state (key) values ('cron'), ('net') on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 2. Noter un événement. p_once : au plus une fois par heure pour cette clé. Ne lève jamais d'erreur.
-- ---------------------------------------------------------------------
create or replace function public.journal_svc_add(p_level text, p_action text, p_message text, p_user uuid default null,
  p_details jsonb default '{}'::jsonb, p_once text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_email text; v_ident text;
begin
  if p_once is not null then
    insert into public.journal_state as s (key, at) values ('once:' || left(p_once, 200), now())
    on conflict (key) do update set at = now() where s.at <= now() - interval '1 hour';
    if not found then return false; end if;
  end if;
  if p_user is not null then
    select u.email into v_email from auth.users u where u.id = p_user;
    select p.identifiant into v_ident from public.profiles p where p.user_id = p_user;
    if v_email like '%@vocab.local' then v_email := null; end if;          -- ancien compte sans vrai e-mail
  end if;
  insert into public.journal_queue (level, action, message, user_email, details)
  values (p_level, p_action, left(regexp_replace(p_message, '\s+', ' ', 'g'), 500), v_email,
          jsonb_strip_nulls(coalesce(p_details, '{}'::jsonb) || jsonb_build_object('identifiant', v_ident, 'date', now())));
  return true;
exception when others then
  raise warning 'journal_svc_add : %', sqlerrm;
  return false;
end $$;

-- Nom affiché d'un compte.
create or replace function public.journal_who(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select identifiant from public.profiles where user_id = p_user), 'compte inconnu');
$$;

-- ---------------------------------------------------------------------
-- 3. Déclencheurs
-- ---------------------------------------------------------------------
create or replace function public.journal_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if tg_table_name = 'backups' then
      if new.status = 'ok' then
        perform public.journal_svc_add('info', 'sauvegarde', format('Sauvegarde de l''appli faite : %s Mo, %s comptes, %s cartes',
          round(coalesce(new.size_bytes, 0) / 1048576.0, 1), coalesce(new.accounts, 0), coalesce(new.cards, 0)), null,
          jsonb_build_object('type', new.kind, 'fichier', new.file_name, 'duree_ms', new.duration_ms));
      else
        perform public.journal_svc_add('error', 'sauvegarde', 'Sauvegarde de l''appli ratée : ' || coalesce(new.message, 'raison inconnue'),
          null, jsonb_build_object('type', new.kind));
      end if;
    elsif tg_table_name = 'card_reports' then
      perform public.journal_svc_add('info', 'signalement', 'Nouveau signalement de carte par ' || public.journal_who(new.user_id),
        new.user_id, jsonb_build_object('motif', new.reason, 'origine', new.scope));
    elsif tg_table_name = 'ideas' then
      perform public.journal_svc_add('info', 'idee', 'Nouvelle idée de ' || public.journal_who(new.user_id),
        new.user_id, jsonb_build_object('categorie', new.category));
    elsif tg_table_name = 'admin_messages' then
      perform public.journal_svc_add('info', 'message', 'Nouveau message à l''équipe de ' || public.journal_who(new.user_id), new.user_id);
    elsif tg_table_name = 'profiles' then
      perform public.journal_svc_add('info', case when new.blocked then 'compte_bloque' else 'compte_debloque' end,
        format('Compte %s : %s', case when new.blocked then 'bloqué' else 'débloqué' end, new.identifiant), new.user_id);
    elsif tg_table_name = 'users' and tg_op = 'DELETE' then
      perform public.journal_svc_add('warn', 'compte_supprime', 'Compte supprimé : ' || public.journal_who(old.id), old.id);
    elsif tg_table_name = 'users' then
      perform public.journal_svc_add('info', 'compte_cree', 'Nouveau compte : ' || public.journal_who(new.id), new.id);
    elsif tg_table_name = 'push_config' then
      perform public.journal_svc_add('error', 'erreur_fonction', 'send-push : ' || left(new.last_tick ->> 'errors', 300), null,
        jsonb_build_object('fonction', 'send-push'), 'fonction:send-push');
    end if;
  exception when others then
    raise warning 'journal_trg (%) : %', tg_table_name, sqlerrm;
  end;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists journal_backup on public.backups;
create trigger journal_backup after update of status on public.backups for each row
  when (old.status = 'running' and new.status in ('ok', 'error')) execute function public.journal_trg();
drop trigger if exists journal_report on public.card_reports;
create trigger journal_report after insert on public.card_reports for each row execute function public.journal_trg();
drop trigger if exists journal_idea on public.ideas;
create trigger journal_idea after insert on public.ideas for each row execute function public.journal_trg();
drop trigger if exists journal_message on public.admin_messages;
create trigger journal_message after insert on public.admin_messages for each row
  when (new.dir = 'to_team') execute function public.journal_trg();
drop trigger if exists journal_block on public.profiles;
create trigger journal_block after update of blocked on public.profiles for each row
  when (old.blocked is distinct from new.blocked) execute function public.journal_trg();
drop trigger if exists journal_tick on public.push_config;
create trigger journal_tick after update of last_tick on public.push_config for each row
  when (jsonb_typeof(new.last_tick -> 'errors') = 'array' and new.last_tick -> 'errors' <> '[]'::jsonb)
  execute function public.journal_trg();
-- Comptes : « créé » quand l'e-mail est confirmé (un essai jamais confirmé n'est pas un compte, ni sa suppression).
-- Le nom zz_ fait passer ce déclencheur après on_auth_user_created, qui crée la ligne profiles.
drop trigger if exists zz_journal_new on auth.users;
create trigger zz_journal_new after insert on auth.users for each row
  when (new.email_confirmed_at is not null) execute function public.journal_trg();
drop trigger if exists zz_journal_confirm on auth.users;
create trigger zz_journal_confirm after update of email_confirmed_at on auth.users for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function public.journal_trg();
drop trigger if exists zz_journal_delete on auth.users;
create trigger zz_journal_delete before delete on auth.users for each row
  when (old.email_confirmed_at is not null) execute function public.journal_trg();

-- ---------------------------------------------------------------------
-- 4. Pannes cherchées toutes les 5 minutes : pg_cron, appels aux fonctions edge (pg_net), erreurs de l'appli
-- ---------------------------------------------------------------------
create or replace function public.journal_collect_svc() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v_from timestamptz; v_n bigint; v_people bigint; v_top text;
begin
  -- Tâches pg_cron en échec.
  begin
    select at into v_from from public.journal_state where key = 'cron';
    update public.journal_state set at = now() where key = 'cron';
    for r in select coalesce(j.jobname, 'tâche ' || d.jobid) as job, max(d.return_message) as msg, count(*) as n
               from cron.job_run_details d left join cron.job j on j.jobid = d.jobid
              where d.status = 'failed' and d.end_time > v_from and d.end_time <= now()
              group by 1 loop
      perform public.journal_svc_add('error', 'erreur_cron', format('Tâche %s en échec : %s', r.job, left(coalesce(r.msg, '?'), 300)),
        null, jsonb_build_object('tache', r.job, 'nombre', r.n), 'cron:' || r.job);
    end loop;
  exception when others then raise warning 'journal cron : %', sqlerrm;
  end;
  -- Fonctions edge qui n'ont pas répondu ou ont planté (les erreurs qu'elles attrapent, elles les notent elles-mêmes).
  begin
    select at into v_from from public.journal_state where key = 'net';
    update public.journal_state set at = now() where key = 'net';
    select count(*), max(coalesce(nullif(x.error_msg, ''), 'réponse ' || x.status_code)) into v_n, v_top
      from net._http_response x
     where x.created > v_from and x.created <= now()
       and (x.error_msg is not null or x.timed_out or x.status_code >= 400)
       and coalesce(x.content, '') !~ '"error" *: *"(server|backup_failed)"';
    if v_n > 0 then
      perform public.journal_svc_add('error', 'erreur_fonction', format('Appel à une fonction du serveur en échec (%s) : %s', v_n, left(v_top, 300)),
        null, jsonb_build_object('nombre', v_n), 'fonction:appel');
    end if;
  exception when others then raise warning 'journal net : %', sqlerrm;
  end;
  -- Pic d'erreurs dans l'appli.
  begin
    select coalesce(sum(e.n), 0), count(distinct coalesce(e.user_id::text, e.device_id)) into v_n, v_people
      from public.client_error_events e
     where e.received_at > greatest(now() - interval '1 hour',
             coalesce((select at from public.journal_state where key = 'once:erreurs_appli'), '-infinity'));
    if v_n > 10 then
      perform public.journal_svc_add('warn', 'erreurs_appli', format('Pic d''erreurs dans l''appli : %s en une heure, %s personne(s)', v_n, v_people),
        null, jsonb_build_object('nombre', v_n, 'personnes', v_people, 'ecran', 'https://dashboard.nuagepean.fr/vocab-admin.html#erreurs'),
        'erreurs_appli');
    end if;
  exception when others then raise warning 'journal erreurs : %', sqlerrm;
  end;
  -- Ménage : événements jamais partis après 3 jours, vieux repères.
  delete from public.journal_queue where created_at < now() - interval '3 days';
  delete from public.journal_state where key like 'once:%' and at < now() - interval '2 days';
end $$;

-- ---------------------------------------------------------------------
-- 5. Pour la fonction edge « journal » : prendre un paquet, le retirer une fois envoyé, le remettre sinon
-- ---------------------------------------------------------------------
create or replace function public.journal_svc_take(p_max integer default 50) returns jsonb
language sql security definer set search_path = '' as $$
  with pick as (
    select id from public.journal_queue
     where taken_at is null or taken_at < now() - interval '4 minutes'
     order by id limit least(greatest(p_max, 1), 50) for update skip locked
  ), upd as (
    update public.journal_queue q set taken_at = now(), tries = q.tries + 1 from pick where q.id = pick.id returning q.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'level', level, 'action', action, 'message', message,
           'user_email', user_email, 'details', details) order by id), '[]'::jsonb) from upd;
$$;
create or replace function public.journal_svc_done(p_ids bigint[], p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ok then delete from public.journal_queue where id = any (p_ids);
  else update public.journal_queue set taken_at = null where id = any (p_ids);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6. Planificateur : même principe que push_cron_call (secret PUSH_CRON_SECRET lu dans Vault). File vide : aucun appel.
-- ---------------------------------------------------------------------
create or replace function public.journal_cron_call() returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_secret text; v_url text; v_id bigint;
begin
  perform public.journal_collect_svc();
  if not exists (select 1 from public.journal_queue) then return null; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'PUSH_CRON_SECRET' limit 1;
  if coalesce(v_secret, '') = '' then
    raise warning 'PUSH_CRON_SECRET absent de Vault : journal non envoyé';
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'JOURNAL_FN_URL' limit 1;
  select net.http_post(
           url := coalesce(nullif(btrim(v_url), ''), 'http://web:8000/functions/v1/journal'),
           body := jsonb_build_object('action', 'flush'),
           headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
           timeout_milliseconds := 60000)
    into v_id;
  return v_id;
end $$;

revoke all on function public.journal_svc_add(text, text, text, uuid, jsonb, text), public.journal_who(uuid), public.journal_trg(),
  public.journal_collect_svc(), public.journal_svc_take(integer), public.journal_svc_done(bigint[], boolean),
  public.journal_cron_call() from public, anon, authenticated;
grant execute on function public.journal_svc_add(text, text, text, uuid, jsonb, text), public.journal_svc_take(integer),
  public.journal_svc_done(bigint[], boolean) to service_role;

select cron.schedule('vocab-journal', '*/5 * * * *', 'select public.journal_cron_call();');

notify pgrst, 'reload schema';
