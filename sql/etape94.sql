-- =====================================================================
-- ÉTAPE 94 — Installation obligatoire de l'appli (réglage « install_required »)
-- À lancer sur la base de Vocab (TrueNAS, conteneur db), APRÈS le script de l'étape 50 (table app_settings,
-- fonction backups_admin). Relançable sans danger, sans perte de données.
--
-- Ce que fait le script :
--   * 2 NOUVELLES fonctions : install_required_get() et admin_install_required_set(p_on boolean).
--   * Aucune table ajoutée (la valeur est une ligne de app_settings, clé « install_required »).
--   * AUCUNE fonction existante n'est remplacée.
--
-- Valeur : true = Vocab ne marche plus dans un onglet du navigateur (écran « Installe Vocab », js/installer.js) ;
-- false = Vocab marche aussi dans le navigateur. Sans ligne : true (activé).
-- =====================================================================

-- 1. Lecture : tout le monde, même avant la connexion (anon). { "on": bool, "updated_at": horodatage | null }
create or replace function public.install_required_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'on', coalesce((select case when jsonb_typeof(s.value) = 'boolean' then (s.value #>> '{}')::boolean end
                      from public.app_settings s where s.key = 'install_required'), true),
    'updated_at', (select s.updated_at from public.app_settings s where s.key = 'install_required'));
$$;

-- 2. Écriture : admin non bloqué seulement (42501 sinon, comme admin_settings_set).
--    Noté au journal : kind admin_settings, data { key, value, old }. Renvoie install_required_get().
create or replace function public.admin_install_required_set(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_old jsonb; v_new jsonb;
begin
  v_uid := public.backups_admin();                                   -- contrôle admin non bloqué (42501)
  if p_on is null then
    raise exception 'valeur refusée (true ou false)' using errcode = 'P0001', hint = 'set_value';
  end if;
  v_new := to_jsonb(p_on);
  select s.value into v_old from public.app_settings s where s.key = 'install_required';
  insert into public.app_settings as s (key, value, updated_at, updated_by) values ('install_required', v_new, now(), v_uid)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = v_uid;
  insert into public.activity_log (user_id, kind, data)
  values (v_uid, 'admin_settings', jsonb_build_object('key', 'install_required', 'value', v_new, 'old', v_old));
  return public.install_required_get();
end $$;

-- 3. Droits : lecture pour anon et comptes connectés ; écriture pour les comptes connectés (la fonction vérifie l'admin).
revoke all on function public.install_required_get() from public;
grant execute on function public.install_required_get() to anon, authenticated, service_role;
revoke all on function public.admin_install_required_set(boolean) from public, anon;
grant execute on function public.admin_install_required_set(boolean) to authenticated;

-- PostgREST : relire le schéma (nouvelles fonctions visibles tout de suite).
notify pgrst, 'reload schema';

-- 4. Vérification (lecture seule) : 4 lignes, toutes « oui »
select 'fonction install_required_get' as controle,
       case when to_regprocedure('public.install_required_get()') is not null then 'oui' else 'NON' end as resultat
union all
select 'fonction admin_install_required_set',
       case when to_regprocedure('public.admin_install_required_set(boolean)') is not null then 'oui' else 'NON' end
union all
select 'install_required_get : permise à anon',
       case when has_function_privilege('anon', 'public.install_required_get()', 'execute') then 'oui' else 'NON' end
union all
select 'admin_install_required_set : refusée à anon',
       case when not has_function_privilege('anon', 'public.admin_install_required_set(boolean)', 'execute') then 'oui' else 'NON' end;
