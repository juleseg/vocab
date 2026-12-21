-- =====================================================================
-- ÉTAPE 102 — Limites Claude par personne (demande D-vocab-4 du dashboard nuagepean)
-- Détail : juleseg/dashboard, contrats/vocab-limites-claude.md. À lancer sur la base de Vocab (TrueNAS) en supabase_admin,
-- d'un seul bloc (psql -1). Relançable sans danger, sans perte de données.
--
-- Principe :
--   - Une demande faite par un apprenant (complete, verify, generate, story, sentence, libellé sans « 🤖 ») reçoit une ligne
--     claude_quota à l'état « check » au moment où elle est créée. claude_queue_take ne prend PAS une demande dont la ligne
--     est « check » ou « held » : la tâche horaire ne la voit pas encore.
--   - Toutes les minutes, pg_cron appelle la fonction edge « claude-quota » (seulement s'il y a quelque chose à faire). Elle
--     déclare chaque demande au dashboard (POST /api/v1/claude/requests, clé DASHBOARD_API_KEY, idempotent sur ref) :
--       accepted → « ok » (la demande part dans la file) ; held → « held » (blocked, next_at gardés pour l'appli) ;
--       dashboard muet plus de 2 minutes, clé absente ou refus → « skip » (la demande part quand même : on ne bloque
--       jamais un apprenant pour une panne).
--   - Toutes les 5 minutes s'il y a des « held » : GET /api/v1/claude/released?since=… → « ok ». Au plus une fois par heure,
--     une « held » dont next_at est passé est relue (GET /api/v1/claude/requests/<ref>) : accepted → « ok » ;
--     cancelled → demande supprimée dans Vocab.
--   - L'apprenant supprime une demande « held » dans l'appli → « cancel » → POST /api/v1/claude/requests/<ref>/cancel.
--   - Ancien compte en identifiant@vocab.local : déclaré avec cette adresse (preset par défaut du dashboard).
--   - report, dict_dupes et les demandes automatiques « 🤖 » ne sont jamais déclarées (décision de Jules du 21/12).
--
-- Pour tout arrêter (les demandes repartent toutes dans la file) :
--   select cron.unschedule('vocab-claude-quota'); update public.claude_quota set state = 'skip' where state in ('check', 'held');
-- =====================================================================

-- 1. Table (fermée : l'appli lit seulement ses lignes « held » par claude_quota_mine)
create table if not exists public.claude_quota (
  request_id uuid primary key,
  user_id    uuid not null,
  email      text,
  kind       text not null,
  label      text not null default '',
  state      text not null default 'check' check (state in ('check', 'held', 'ok', 'skip', 'cancel', 'cancelled')),
  blocked    text[] not null default '{}',
  next_at    timestamptz,
  note       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  checked_at timestamptz
);
create index if not exists claude_quota_state on public.claude_quota (state) where state in ('check', 'held', 'cancel');
create table if not exists public.claude_quota_meta (
  key text primary key,
  at  timestamptz,
  val text
);
alter table public.claude_quota enable row level security;
alter table public.claude_quota_meta enable row level security;
revoke all on public.claude_quota, public.claude_quota_meta from public, anon, authenticated;
grant all on public.claude_quota, public.claude_quota_meta to service_role;

-- 2. À la création d'une demande : ligne « check » (jamais d'erreur qui ferait échouer la demande)
create or replace function public.claude_quota_trg_ins() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if new.kind in ('complete', 'verify', 'generate', 'story', 'sentence')
       and coalesce(new.label, '') not like '🤖%' and new.status = 'pending' then
      insert into public.claude_quota (request_id, user_id, email, kind, label)
      values (new.id, new.user_id, (select u.email from auth.users u where u.id = new.user_id), new.kind, left(coalesce(new.label, ''), 200))
      on conflict (request_id) do nothing;
    end if;
  exception when others then
    raise warning 'claude_quota_trg_ins : %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists zz_claude_quota_ins on public.claude_requests;
create trigger zz_claude_quota_ins after insert on public.claude_requests for each row execute function public.claude_quota_trg_ins();

-- Demande supprimée (annulée par l'apprenant, compte supprimé…) : « held » → « cancel » (à dire au dashboard) ; sinon la
-- ligne disparaît (« check » pas encore déclarée : rien à annuler ; « ok » : elle a compté, pas de remboursement).
create or replace function public.claude_quota_trg_del() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    update public.claude_quota set state = 'cancel', updated_at = now() where request_id = old.id and state = 'held';
    if not found then delete from public.claude_quota where request_id = old.id and state in ('check', 'ok', 'skip'); end if;
  exception when others then
    raise warning 'claude_quota_trg_del : %', sqlerrm;
  end;
  return old;
end $$;
drop trigger if exists zz_claude_quota_del on public.claude_requests;
create trigger zz_claude_quota_del after delete on public.claude_requests for each row execute function public.claude_quota_trg_del();

-- 3. claude_queue_take : ne plus prendre une demande en « check » ou « held ». Modifiée sur sa définition ACTUELLE (lue
--    dans la base) : seule la condition « q.status = 'pending' » du choix des demandes est complétée. Signature inchangée.
do $$
declare v_def text; v_old text := 'where q.status = ''pending''';
        v_new text := 'where q.status = ''pending'' and not exists (select 1 from public.claude_quota z where z.request_id = q.id and z.state in (''check'', ''held''))';
begin
  select pg_get_functiondef('public.claude_queue_take(integer)'::regprocedure) into v_def;
  if position('claude_quota' in v_def) > 0 then
    raise notice 'claude_queue_take : déjà modifiée';
  elsif (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'claude_queue_take : condition « % » introuvable ou en double, rien n''est changé', v_old;
  else
    execute replace(v_def, v_old, v_new);
  end if;
end $$;

-- 4. Pour la fonction edge « claude-quota » (clé de service seulement)
create or replace function public.claude_quota_svc_work(p_max integer default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rel timestamptz; v_since text;
begin
  select at, val into v_rel, v_since from public.claude_quota_meta where key = 'released';
  return jsonb_build_object(
    'check', coalesce((select jsonb_agg(jsonb_build_object('ref', request_id, 'email', email, 'kind', kind, 'label', label,
               'created_at', created_at) order by created_at)
               from (select * from public.claude_quota where state = 'check' order by created_at limit p_max) x), '[]'::jsonb),
    'cancel', coalesce((select jsonb_agg(request_id) from (select request_id from public.claude_quota where state = 'cancel' limit p_max) x), '[]'::jsonb),
    'released_due', exists (select 1 from public.claude_quota where state = 'held')
                    and (v_rel is null or v_rel < now() - interval '5 minutes' + interval '20 seconds'),
    'since', v_since,
    'recheck', coalesce((select jsonb_agg(request_id) from (select request_id from public.claude_quota
               where state = 'held' and coalesce(next_at, '-infinity') < now()
                 and coalesce(checked_at, '-infinity') < now() - interval '1 hour' limit p_max) x), '[]'::jsonb));
end $$;

-- p : [{ref, state: ok|held|skip|cancelled|gone, blocked?, next_at?, note?}] ; « gone » = annulée sur le dashboard :
-- la demande est supprimée dans Vocab si elle n'a pas encore été prise. p_since : nouveau repère de « released ».
create or replace function public.claude_quota_svc_set(p jsonb, p_since text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare it jsonb; v_n integer := 0; v_ref uuid; v_st text;
begin
  for it in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    begin
      v_ref := (it ->> 'ref')::uuid; v_st := it ->> 'state';
      if v_st = 'gone' then
        update public.claude_quota set state = 'cancelled', updated_at = now(), checked_at = now(), note = 'annulée sur le dashboard'
         where request_id = v_ref and state = 'held';
        delete from public.claude_requests where id = v_ref and status = 'pending';
      elsif v_st = 'checked' then
        update public.claude_quota set checked_at = now() where request_id = v_ref;
      elsif v_st in ('ok', 'held', 'skip', 'cancelled') then
        update public.claude_quota q
           set state = v_st, updated_at = now(), checked_at = now(),
               blocked = case when v_st = 'held' then coalesce((select array_agg(x) from jsonb_array_elements_text(it -> 'blocked') x), '{}') else q.blocked end,
               next_at = case when v_st = 'held' then nullif(it ->> 'next_at', '')::timestamptz else q.next_at end,
               note = left(it ->> 'note', 200)
         where q.request_id = v_ref
           and (q.state in ('check', 'held') or (q.state = 'cancel' and v_st = 'cancelled'));
      end if;
      v_n := v_n + 1;
    exception when others then
      raise warning 'claude_quota_svc_set : %', sqlerrm;
    end;
  end loop;
  if p_since is not null then
    insert into public.claude_quota_meta (key, at, val) values ('released', now(), p_since)
    on conflict (key) do update set at = now(), val = excluded.val;
  end if;
  return v_n;
end $$;

-- Clé du dashboard absente : tout ce qui attend part dans la file.
create or replace function public.claude_quota_svc_release_all() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update public.claude_quota set state = 'skip', updated_at = now(), checked_at = now(), note = 'clé du dashboard absente'
   where state in ('check', 'held');
  get diagnostics v_n = row_count;
  update public.claude_quota set state = 'cancelled', updated_at = now() where state = 'cancel';
  return v_n;
end $$;

-- Ménage : lignes finies de plus de 30 jours.
create or replace function public.claude_quota_clean_svc() returns void
language sql security definer set search_path = '' as $$
  delete from public.claude_quota where state in ('ok', 'skip', 'cancelled') and updated_at < now() - interval '30 days';
$$;

-- 5. Planificateur : toutes les minutes, n'appelle la fonction edge que s'il y a quelque chose à faire.
create or replace function public.claude_quota_cron_call() returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_secret text; v_url text; v_id bigint; v_rel timestamptz;
begin
  if extract(minute from now()) = 17 then perform public.claude_quota_clean_svc(); end if;
  select at into v_rel from public.claude_quota_meta where key = 'released';
  if not exists (select 1 from public.claude_quota where state in ('check', 'cancel'))
     and not (exists (select 1 from public.claude_quota where state = 'held')
              and (v_rel is null or v_rel < now() - interval '5 minutes' + interval '20 seconds'))
     and not exists (select 1 from public.claude_quota where state = 'held' and coalesce(next_at, '-infinity') < now()
                       and coalesce(checked_at, '-infinity') < now() - interval '1 hour') then
    return null;
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'PUSH_CRON_SECRET' limit 1;
  if coalesce(v_secret, '') = '' then
    raise warning 'PUSH_CRON_SECRET absent de Vault : limites Claude non vérifiées';
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'CLAUDE_QUOTA_FN_URL' limit 1;
  select net.http_post(
           url := coalesce(nullif(btrim(v_url), ''), 'http://web:8000/functions/v1/claude-quota'),
           body := jsonb_build_object('action', 'sync'),
           headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
           timeout_milliseconds := 55000)
    into v_id;
  return v_id;
end $$;

-- 6. Pour l'appli : ses demandes en attente de crédits, { request_id, blocked, next_at }.
create or replace function public.claude_quota_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('request_id', q.request_id, 'blocked', to_jsonb(q.blocked), 'next_at', q.next_at)
                            order by q.created_at), '[]'::jsonb)
    from public.claude_quota q
   where q.user_id = auth.uid() and q.state in ('check', 'held');
$$;

revoke all on function public.claude_quota_trg_ins(), public.claude_quota_trg_del(), public.claude_quota_svc_work(integer),
  public.claude_quota_svc_set(jsonb, text), public.claude_quota_svc_release_all(), public.claude_quota_clean_svc(), public.claude_quota_cron_call(),
  public.claude_quota_mine() from public, anon, authenticated;
grant execute on function public.claude_quota_svc_work(integer), public.claude_quota_svc_set(jsonb, text),
  public.claude_quota_svc_release_all() to service_role;
grant execute on function public.claude_quota_mine() to authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'vocab-claude-quota';
select cron.schedule('vocab-claude-quota', '* * * * *', 'select public.claude_quota_cron_call();');
notify pgrst, 'reload schema';

-- 7. Vérification (une ligne, tout à « oui »)
select
  case when position('claude_quota' in pg_get_functiondef('public.claude_queue_take(integer)'::regprocedure)) > 0 then 'oui' else 'NON' end as file_filtree,
  case when (select count(*) from pg_trigger where tgrelid = 'public.claude_requests'::regclass
              and tgname in ('zz_claude_quota_ins', 'zz_claude_quota_del')) = 2 then 'oui' else 'NON' end as declencheurs,
  case when exists (select 1 from cron.job where jobname = 'vocab-claude-quota') then 'oui' else 'NON' end as planificateur,
  case when has_function_privilege('authenticated', 'public.claude_quota_mine()', 'execute')
        and not has_function_privilege('anon', 'public.claude_quota_mine()', 'execute')
        and not has_function_privilege('authenticated', 'public.claude_quota_svc_set(jsonb, text)', 'execute')
        and not has_table_privilege('authenticated', 'public.claude_quota', 'select') then 'oui' else 'NON' end as droits;
