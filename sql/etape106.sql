-- =====================================================================
-- ÉTAPE 106 — Amis communs avec le dashboard nuagepean (demande D-vocab-8)
-- Règles et API : juleseg/dashboard, contrats/amis.md. À lancer sur la base de Vocab (TrueNAS) en supabase_admin, d'un seul
-- bloc (psql -1). Relançable sans danger, sans perte de données.
--
-- Principe :
--   - Toutes les 5 minutes, pg_cron appelle la fonction edge « amis » : elle lit les amitiés du dashboard (GET /api/v1/amis),
--     les applique ici (amis_svc_apply), puis envoie la liste complète des amitiés de Vocab (amis_svc_list → PUT).
--   - Un compte est « relié » s'il s'est déjà connecté avec nuagepean : auth.identities, provider « custom:nuagepean »,
--     provider_id = sub du compte nuagepean. Les autres comptes sont ignorés.
--   - Une entrée du dashboard (paire + « depuis ») n'est appliquée qu'UNE fois (table nuage_amis) : un ami retiré ou bloqué
--     dans Vocab ne revient pas. Une nouvelle acceptation dans le dashboard a un « depuis » plus récent : elle est appliquée.
--   - Un blocage (status = 'blocked') n'est jamais modifié.
--   - L'amitié créée porte la date « depuis » du dashboard, pas l'heure du passage : un retrait fait juste après l'accord
--     est ainsi toujours plus récent que l'amitié, et donc appliqué.
--
-- Pour tout arrêter : select cron.unschedule('vocab-amis');
-- =====================================================================

-- 1. Dernière entrée du dashboard déjà appliquée, par paire (a < b).
create table if not exists public.nuage_amis (
  a      uuid not null references auth.users(id) on delete cascade,
  b      uuid not null references auth.users(id) on delete cascade,
  depuis timestamptz not null,
  primary key (a, b),
  constraint nuage_amis_ordre check (a < b)
);
create index if not exists nuage_amis_b on public.nuage_amis (b);
alter table public.nuage_amis enable row level security;
revoke all on table public.nuage_amis from public, anon, authenticated;
grant all on table public.nuage_amis to service_role;

-- 2. Sub nuagepean d'un compte (null : jamais connecté avec nuagepean, ou compte bloqué).
create or replace function public.amis_svc_sub(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select i.provider_id from auth.identities i join public.profiles p on p.user_id = i.user_id
   where i.user_id = p_user and i.provider = 'custom:nuagepean' and not coalesce(p.blocked, false)
   order by i.last_sign_in_at desc nulls last limit 1;
$$;

-- 3. Applique les entrées du dashboard : p_amis = [{a, b, depuis}], p_retires = [{a, b, le}] (a, b = subs).
create or replace function public.amis_svc_apply(p_amis jsonb, p_retires jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e record; r public.friendships; v_crees integer := 0; v_retires integer := 0; v_n integer;
begin
  -- Retraits d'abord : seulement une amitié plus ancienne que le retrait.
  for e in
    select least(ia.user_id, ib.user_id) as a, greatest(ia.user_id, ib.user_id) as b, max((x ->> 'le')::timestamptz) as le
      from jsonb_array_elements(coalesce(p_retires, '[]'::jsonb)) x
      join auth.identities ia on ia.provider = 'custom:nuagepean' and ia.provider_id = x ->> 'a'
      join auth.identities ib on ib.provider = 'custom:nuagepean' and ib.provider_id = x ->> 'b'
     where ia.user_id <> ib.user_id group by 1, 2 order by 1, 2
  loop
    delete from public.friendships f
     where least(f.requester, f.addressee) = e.a and greatest(f.requester, f.addressee) = e.b
       and f.status = 'accepted' and coalesce(f.responded_at, f.created_at) < e.le;
    get diagnostics v_n = row_count;
    v_retires := v_retires + v_n;
  end loop;

  for e in
    select least(ia.user_id, ib.user_id) as a, greatest(ia.user_id, ib.user_id) as b, max((x ->> 'depuis')::timestamptz) as depuis
      from jsonb_array_elements(coalesce(p_amis, '[]'::jsonb)) x
      join auth.identities ia on ia.provider = 'custom:nuagepean' and ia.provider_id = x ->> 'a'
      join auth.identities ib on ib.provider = 'custom:nuagepean' and ib.provider_id = x ->> 'b'
     where ia.user_id <> ib.user_id and x ->> 'depuis' is not null group by 1, 2 order by 1, 2
  loop
    continue when exists (select 1 from public.nuage_amis n where n.a = e.a and n.b = e.b and n.depuis >= e.depuis);
    perform public.fr_lock(e.a, e.b);
    -- Notée d'abord : si un autre passage vient de l'appliquer, rien à refaire.
    insert into public.nuage_amis as n (a, b, depuis) values (e.a, e.b, e.depuis)
      on conflict (a, b) do update set depuis = excluded.depuis where n.depuis < excluded.depuis;
    continue when not found;
    select * into r from public.friendships f
     where least(f.requester, f.addressee) = e.a and greatest(f.requester, f.addressee) = e.b for update;
    if r.id is null then
      insert into public.friendships (requester, addressee, status, created_at, responded_at)
      values (e.a, e.b, 'accepted', e.depuis, e.depuis);
      v_crees := v_crees + 1;
    elsif r.status in ('pending', 'declined') then
      update public.friendships set status = 'accepted', responded_at = e.depuis, link_token = null where id = r.id;
      v_crees := v_crees + 1;
    end if;   -- déjà amis, ou bloqué : rien
  end loop;
  return jsonb_build_object('crees', v_crees, 'retires', v_retires);
end $$;

-- 4. Liste complète des amitiés acceptées entre comptes reliés : [{a, b}] (subs).
create or replace function public.amis_svc_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('a', ia.provider_id, 'b', ib.provider_id)), '[]'::jsonb)
    from public.friendships f
    join auth.identities ia on ia.provider = 'custom:nuagepean' and ia.user_id = f.requester
    join auth.identities ib on ib.provider = 'custom:nuagepean' and ib.user_id = f.addressee
   where f.status = 'accepted';
$$;

-- 5. Planificateur : même principe que journal_cron_call (secret PUSH_CRON_SECRET lu dans Vault). Aucun compte relié : aucun appel.
create or replace function public.amis_cron_call() returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_secret text; v_url text; v_id bigint;
begin
  if not exists (select 1 from auth.identities where provider = 'custom:nuagepean') then return null; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'PUSH_CRON_SECRET' limit 1;
  if coalesce(v_secret, '') = '' then
    raise warning 'PUSH_CRON_SECRET absent de Vault : amis non synchronisés';
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'AMIS_FN_URL' limit 1;
  select net.http_post(
           url := coalesce(nullif(btrim(v_url), ''), 'http://web:8000/functions/v1/amis'),
           body := jsonb_build_object('action', 'sync'),
           headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
           timeout_milliseconds := 60000)
    into v_id;
  return v_id;
end $$;

revoke all on function public.amis_svc_sub(uuid), public.amis_svc_apply(jsonb, jsonb), public.amis_svc_list(), public.amis_cron_call()
  from public, anon, authenticated;
grant execute on function public.amis_svc_sub(uuid), public.amis_svc_apply(jsonb, jsonb), public.amis_svc_list() to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'vocab-amis';
select cron.schedule('vocab-amis', '2-59/5 * * * *', 'select public.amis_cron_call();');
notify pgrst, 'reload schema';

-- 6. Vérification (une ligne, tout à « oui »)
select
  case when to_regclass('public.nuage_amis') is not null then 'oui' else 'NON' end as table_amis,
  case when exists (select 1 from cron.job where jobname = 'vocab-amis') then 'oui' else 'NON' end as planificateur,
  case when has_function_privilege('service_role', 'public.amis_svc_apply(jsonb, jsonb)', 'execute')
        and not has_function_privilege('authenticated', 'public.amis_svc_apply(jsonb, jsonb)', 'execute')
        and not has_function_privilege('anon', 'public.amis_svc_sub(uuid)', 'execute')
        and not has_table_privilege('authenticated', 'public.nuage_amis', 'select') then 'oui' else 'NON' end as droits;
