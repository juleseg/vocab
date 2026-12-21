-- =====================================================================================
-- supabase-etape88.sql — ÉTAPE 88 : BLOCAGE SERVEUR DES ANCIENNES VERSIONS
-- =====================================================================================
-- L'appli (version 88 et suivantes) envoie sa version dans l'en-tête « x-app-version » de chaque requête de données
-- (/rest/v1/). Le serveur compare cette version au réglage « min_app_version » (table app_settings, 0 = DÉSACTIVÉ).
-- Appareil trop ancien, ou qui n'envoie pas sa version : TOUT est refusé (tables et fonctions), avec l'erreur
--   HTTP 426, code « PT426 », message « app_version_too_old », details = version minimale, hint = « app_version ».
--
-- Deux verrous :
--   A. Contrôle à CHAQUE requête de données : fonction public.app_version_gate(), branchée sur PostgREST par
--      « pgrst.db_pre_request » (rôle authenticator). Elle couvre TOUTES les tables et TOUTES les fonctions (rpc).
--   B. Règle RLS restrictive sur user_data (« user_data: version minimale ») : second verrou, indépendant du premier
--      (il tient même si le réglage A est retiré, et pour ce qui ne passe pas par PostgREST).
-- Toujours autorisés, même à un appareil trop ancien : la connexion (Supabase Auth, hors de ces contrôles) et les
--   fonctions username_exists, app_release_latest, app_settings_get, app_min_version, my_profile, pin_changed,
--   device_touch. Le compte ADMIN n'est jamais bloqué. La clé de service (fonctions Edge, tâche programmée) non plus.
--
-- SANS DANGER À L'INSTALLATION : le réglage est créé à 0 et n'est jamais écrasé par ce script. À 0, rien n'est bloqué.
-- Relançable. Aucune table nouvelle. Aucune fonction ni règle existante n'est remplacée (9 fonctions NOUVELLES,
-- 1 règle RLS NOUVELLE, 1 réglage du rôle authenticator).
--
-- SECOURS — tout débloquer tout de suite (à lancer tel quel) :
--   update public.app_settings set value = '0'::jsonb, updated_at = now() where key = 'min_app_version';
-- SECOURS COMPLET — retirer aussi les deux verrous (si une requête de l'appli échoue alors que le réglage est à 0) :
--   alter role authenticator reset pgrst.db_pre_request;
--   notify pgrst, 'reload config';
--   drop policy if exists "user_data: version minimale" on public.user_data;
-- =====================================================================================

-- 1. Réglage : version minimale acceptée (0 = désactivé). Créé à 0 ; jamais écrasé s'il existe déjà.
insert into public.app_settings (key, value) values ('min_app_version', '0'::jsonb)
on conflict (key) do nothing;

-- 2. Lectures de base : version envoyée par l'appareil, réglage, « cette requête peut-elle passer ? »
-- Version lue dans l'en-tête x-app-version (1 à 6 chiffres, sinon 0 = « ne dit pas sa version » ; même règle que
-- admin_release_devices pour devices.app_version).
create or replace function public.app_version_seen() returns integer
language plpgsql stable set search_path to '' as $function$
declare v text;
begin
  v := btrim(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-app-version', ''));
  return case when v ~ '^[0-9]{1,6}$' then v::integer else 0 end;
exception when others then
  return 0;
end $function$;

-- Réglage min_app_version : entier de 1 à 100000, sinon 0 (désactivé).
create or replace function public.app_min_version_value() returns integer
language plpgsql stable security definer set search_path to '' as $function$
declare v jsonb; n numeric;
begin
  select s.value into v from public.app_settings s where s.key = 'min_app_version';
  if v is null or jsonb_typeof(v) <> 'number' then return 0; end if;
  n := (v #>> '{}')::numeric;
  if n <> trunc(n) or n < 1 or n > 100000 then return 0; end if;
  return n::integer;
exception when others then
  return 0;
end $function$;

-- Vrai si la requête en cours peut toucher aux données : réglage à 0, clé de service, version suffisante, ou admin.
-- Une erreur imprévue ici ne bloque jamais (le blocage est toujours un refus voulu, jamais une panne).
create or replace function public.app_version_ok() returns boolean
language plpgsql stable security definer set search_path to '' as $function$
declare v_min integer; v_role text;
begin
  v_min := public.app_min_version_value();
  if v_min <= 0 then return true; end if;
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                     nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_role = 'service_role' or coalesce(current_setting('role', true), '') = 'service_role' then return true; end if;
  if public.app_version_seen() >= v_min then return true; end if;
  if public.is_admin() then return true; end if;
  return false;
exception when others then
  return true;
end $function$;

-- Pour la règle RLS : vrai, ou l'erreur « version trop ancienne » (jamais « aucune ligne » en silence).
create or replace function public.app_version_check() returns boolean
language plpgsql stable security definer set search_path to '' as $function$
begin
  if public.app_version_ok() then return true; end if;
  raise sqlstate 'PT426' using message = 'app_version_too_old',
    detail = public.app_min_version_value()::text, hint = 'app_version';
end $function$;

-- 3. Contrôle à chaque requête de données (PostgREST, « db_pre_request ») et lecture publique du réglage
create or replace function public.app_version_gate() returns void
language plpgsql security definer set search_path to '' as $function$
declare v_path text;
begin
  if public.app_version_ok() then return; end if;
  -- Toujours autorisés : connexion (profil, PIN forcé), contrôle de version, enregistrement de l'appareil.
  v_path := coalesce(current_setting('request.path', true), '');
  if v_path ~ '^/?(rest/v1/)?rpc/(username_exists|app_release_latest|app_settings_get|app_min_version|my_profile|pin_changed|device_touch)/?$' then
    return;
  end if;
  raise sqlstate 'PT426' using message = 'app_version_too_old',
    detail = public.app_min_version_value()::text, hint = 'app_version';
end $function$;

-- Lecture du réglage par l'appli (même avant la connexion, même par un appareil trop ancien) :
-- { min (0 = désactivé), seen (version reçue de cet appareil, 0 = aucune), ok (cet appareil passe-t-il ?) }.
create or replace function public.app_min_version() returns jsonb
language sql stable security definer set search_path to '' as $function$
  select jsonb_build_object('min', public.app_min_version_value(), 'seen', public.app_version_seen(),
                            'ok', public.app_version_ok());
$function$;

-- 4. Administration → Notifications → Versions : lire, prévoir, régler (cases « Notifications » des modérateurs)
-- Lecture : notif.see ou notif.release (comme admin_release_devices).
create or replace function public.admin_min_version_get() returns jsonb
language plpgsql stable security definer set search_path to '' as $function$
declare v_row public.app_settings; v_hook boolean; v_pol boolean;
begin
  if auth.uid() is null or not public.has_perm_any(array['notif.see', 'notif.release']) then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  select * into v_row from public.app_settings where key = 'min_app_version';
  select exists (select 1 from pg_catalog.pg_db_role_setting s join pg_catalog.pg_roles r on r.oid = s.setrole
                  where r.rolname = 'authenticator'
                    and 'pgrst.db_pre_request=public.app_version_gate' = any (s.setconfig)) into v_hook;
  select exists (select 1 from pg_catalog.pg_policies p
                  where p.schemaname = 'public' and p.tablename = 'user_data'
                    and p.policyname = 'user_data: version minimale') into v_pol;
  return jsonb_build_object(
    'min', public.app_min_version_value(),
    'seen', public.app_version_seen(),
    'updated_at', v_row.updated_at,
    'by', (select p.identifiant from public.profiles p where p.user_id = v_row.updated_by),
    'latest', (select max(r.version) from public.app_release r),
    'hook', v_hook, 'policy', v_pol);
end $function$;

-- Prévision : appareils vus ces 30 derniers jours qui seraient bloqués par la version p_version
-- (version plus basse ou inconnue ; les appareils du compte admin ne sont jamais bloqués : pas comptés).
create or replace function public.admin_min_version_preview(p_version integer) returns jsonb
language plpgsql stable security definer set search_path to '' as $function$
declare v_p integer := greatest(coalesce(p_version, 0), 0); v_out jsonb;
begin
  if auth.uid() is null or not public.has_perm_any(array['notif.see', 'notif.release']) then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  with dev as (
    select d.user_id,
           case when btrim(d.app_version) ~ '^[0-9]{1,6}$' then btrim(d.app_version)::integer else 0 end as v
      from public.devices d
     where d.last_seen >= now() - interval '30 days'
       and not exists (select 1 from public.admins a where a.user_id = d.user_id)
  )
  select jsonb_build_object(
           'version', v_p, 'days', 30,
           'active', count(*),
           'accounts_active', count(distinct user_id),
           'blocked', count(*) filter (where v_p > 0 and v < v_p),
           'accounts', count(distinct user_id) filter (where v_p > 0 and v < v_p),
           'unknown', count(*) filter (where v = 0))
    into v_out from dev;
  return v_out;
end $function$;

-- Réglage : case notif.release (« annoncer une version »). Refusé si la version demandée est plus haute que celle de
-- l'appareil qui fait le réglage (cet appareil prouve que la version existe et que l'en-tête arrive au serveur).
-- Changement noté au journal (activity_log, admin_release / min_version) sous le nom de la personne.
create or replace function public.admin_min_version_set(p_version integer) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid; v_old integer; v_prev jsonb;
begin
  v_uid := public.perm_guard('notif.release');
  if p_version is null or p_version < 0 or p_version > 100000 then
    raise exception 'version minimale refusée (0 à 100000)' using errcode = 'P0001', hint = 'vm_bad';
  end if;
  if p_version > 0 and p_version > public.app_version_seen() then
    raise exception 'version minimale plus haute que la version de cet appareil' using errcode = 'P0001', hint = 'vm_self';
  end if;
  v_old := public.app_min_version_value();
  v_prev := public.admin_min_version_preview(p_version);
  insert into public.app_settings as s (key, value, updated_at, updated_by)
  values ('min_app_version', to_jsonb(p_version), now(), v_uid)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = v_uid;
  if v_old is distinct from p_version then
    insert into public.activity_log (user_id, kind, data)
    values (v_uid, 'admin_release', jsonb_build_object('action', 'min_version', 'version', p_version, 'old', v_old,
            'blocked', v_prev -> 'blocked', 'accounts', v_prev -> 'accounts'));
  end if;
  return public.admin_min_version_get();
end $function$;

-- 5. Droits d'appel
revoke all on function public.app_version_seen() from public;
revoke all on function public.app_min_version_value() from public;
revoke all on function public.app_version_ok() from public;
revoke all on function public.app_version_check() from public;
revoke all on function public.app_version_gate() from public;
revoke all on function public.app_min_version() from public;
grant execute on function public.app_version_seen() to anon, authenticated, service_role;
grant execute on function public.app_min_version_value() to anon, authenticated, service_role;
grant execute on function public.app_version_ok() to anon, authenticated, service_role;
grant execute on function public.app_version_check() to anon, authenticated, service_role;
grant execute on function public.app_version_gate() to anon, authenticated, service_role;
grant execute on function public.app_min_version() to anon, authenticated, service_role;
revoke all on function public.admin_min_version_get() from public, anon;
revoke all on function public.admin_min_version_preview(integer) from public, anon;
revoke all on function public.admin_min_version_set(integer) from public, anon;
grant execute on function public.admin_min_version_get() to authenticated, service_role;
grant execute on function public.admin_min_version_preview(integer) to authenticated, service_role;
grant execute on function public.admin_min_version_set(integer) to authenticated, service_role;

-- 6. Verrou B : règle RLS restrictive sur user_data (s'ajoute aux 4 règles existantes, qui ne sont pas touchées)
drop policy if exists "user_data: version minimale" on public.user_data;
create policy "user_data: version minimale" on public.user_data as restrictive for all to public
  using ((select public.app_version_check()))
  with check ((select public.app_version_check()));

-- 7. Verrou A : contrôle à chaque requête de données (PostgREST). À lancer EN DERNIER.
do $$
declare v_cur text;
begin
  if not (has_function_privilege('anon', 'public.app_version_gate()', 'execute')
      and has_function_privilege('authenticated', 'public.app_version_gate()', 'execute')
      and has_function_privilege('service_role', 'public.app_version_gate()', 'execute')) then
    raise exception 'app_version_gate() n''est pas appelable par anon / authenticated / service_role : contrôle NON activé';
  end if;
  select c into v_cur
    from pg_catalog.pg_db_role_setting s join pg_catalog.pg_roles r on r.oid = s.setrole, unnest(s.setconfig) c
   where r.rolname = 'authenticator' and c like 'pgrst.db_pre_request=%' limit 1;
  if v_cur is not null and v_cur not in ('pgrst.db_pre_request=', 'pgrst.db_pre_request=public.app_version_gate') then
    raise exception 'un autre contrôle est déjà branché (%) : rien n''est changé', v_cur;
  end if;
end $$;
alter role authenticator set pgrst.db_pre_request = 'public.app_version_gate';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- 8. Vérification (lecture seule) : une ligne, tout doit être « oui » ; version_minimale = 0 après l'installation.
select
  case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
        ('app_version_seen', 'app_min_version_value', 'app_version_ok', 'app_version_check', 'app_version_gate',
         'app_min_version', 'admin_min_version_get', 'admin_min_version_preview', 'admin_min_version_set')) = 9
       then 'oui' else 'NON' end as fonctions,
  case when has_function_privilege('anon', 'public.app_version_gate()', 'execute')
        and has_function_privilege('authenticated', 'public.app_version_gate()', 'execute')
        and has_function_privilege('service_role', 'public.app_version_gate()', 'execute')
        and has_function_privilege('anon', 'public.app_min_version()', 'execute')
        and has_function_privilege('authenticated', 'public.app_version_check()', 'execute')
       then 'oui' else 'NON' end as droits_publics,
  case when not has_function_privilege('anon', 'public.admin_min_version_set(integer)', 'execute')
        and not has_function_privilege('anon', 'public.admin_min_version_get()', 'execute')
        and not has_function_privilege('anon', 'public.admin_min_version_preview(integer)', 'execute')
        and has_function_privilege('authenticated', 'public.admin_min_version_set(integer)', 'execute')
       then 'oui' else 'NON' end as droits_admin,
  case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_data'
                     and policyname = 'user_data: version minimale' and permissive = 'RESTRICTIVE')
       then 'oui' else 'NON' end as regle_user_data,
  case when (select count(*) from pg_policies where schemaname = 'public' and tablename = 'user_data') = 5
       then 'oui' else 'NON' end as anciennes_regles_gardees,
  case when exists (select 1 from pg_db_role_setting s join pg_roles r on r.oid = s.setrole
                     where r.rolname = 'authenticator'
                       and 'pgrst.db_pre_request=public.app_version_gate' = any (s.setconfig))
       then 'oui' else 'NON' end as controle_branche,
  case when exists (select 1 from public.app_settings where key = 'min_app_version')
       then 'oui' else 'NON' end as reglage,
  public.app_min_version_value() as version_minimale,
  case when public.app_min_version_value() > 0 or public.app_version_ok() then 'oui' else 'NON' end as rien_bloque_a_zero;
