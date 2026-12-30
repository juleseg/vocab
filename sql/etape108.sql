-- =====================================================================
-- ÉTAPE 108 — Notifications réglées dans le dashboard nuagepean, envoyées par Vocab (demande D-vocab-9)
-- Règles et API : juleseg/dashboard, contrats/notifications.md. À lancer sur la base de Vocab (TrueNAS) en supabase_admin,
-- d'un seul bloc (psql -1). Relançable sans danger. Aucune donnée supprimée ni modifiée.
--
-- Principe (fonction edge « send-push », version 46) :
--   - avant chaque notification, send-push demande au dashboard si la personne la veut (dans l'appli, par e-mail, ou pas) ;
--   - elle le nomme par son sub nuagepean (compte relié), sinon par son e-mail confirmé ; les anciens comptes
--     « @vocab.local » n'ont ni l'un ni l'autre : rien ne change pour eux ;
--   - les sujets déjà coupés dans Vocab (notification_prefs.cat_*) restent coupés : on ne demande même pas ;
--   - une personne sans appareil dans Vocab peut avoir choisi l'e-mail : les règles automatiques ne l'écartent plus.
--
-- Pour tout arrêter (send-push envoie alors comme avant, sans rien demander) :
--   drop function public.push_svc_nuage(uuid[]);
-- Pour reprendre : relancer ce script.
-- =====================================================================

-- 1. Nom d'un compte pour le dashboard : sub nuagepean, sinon e-mail confirmé (null : inconnu du dashboard, ou bloqué).
create or replace function public.push_nuage_compte(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
      (select i.provider_id from auth.identities i where i.user_id = u.id and i.provider = 'custom:nuagepean'
        order by i.last_sign_in_at desc nulls last limit 1),
      case when u.email_confirmed_at is not null and u.email !~* '@vocab\.local$' then nullif(u.email, '') end)
    from auth.users u join public.profiles p on p.user_id = u.id
   where u.id = p_user and not coalesce(p.blocked, false);
$$;

-- 2. Les mêmes, pour une liste de comptes : [{user_id, compte}]. Lue par send-push ; absente : aucun appel au dashboard.
create or replace function public.push_svc_nuage(p_users uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.id, 'compte', x.compte)), '[]'::jsonb)
    from (select u.id, public.push_nuage_compte(u.id) as compte from unnest(p_users) as u(id)) x
   where x.compte is not null;
$$;

-- 3. Peut-on joindre ce compte ? Un appareil abonné, ou un nom connu du dashboard (il a peut-être choisi l'e-mail).
create or replace function public.push_reach(p_user uuid, p_subs integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_subs, 0) > 0 or public.push_nuage_compte(p_user) is not null;
$$;

-- 4. Notifications reportées arrivées à échéance, réservées au passage qui les lit (statut « pending ») : deux passages en
--    même temps n'envoient jamais la même. p_limit compte des notifications (un compte, un envoi), pas des appareils :
--    tous les appareils d'une personne partent ensemble, avec une seule question au dashboard.
create or replace function public.push_svc_due_take(p_limit integer default 300) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with lot as (
    select d.campaign_id, d.user_id from public.notification_deliveries d
     where d.status = 'deferred' and d.deferred_until <= now()
     group by 1, 2 order by min(d.deferred_until) limit least(greatest(coalesce(p_limit, 300), 1), 1000)
  ), pris as (
    update public.notification_deliveries d set status = 'pending' from lot
     where d.campaign_id = lot.campaign_id and d.user_id = lot.user_id and d.status = 'deferred' and d.deferred_until <= now()
    returning d.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', d.id, 'campaign_id', d.campaign_id, 'user_id', d.user_id, 'title', d.title, 'body', d.body, 'url', d.url,
      'lang', d.lang, 'image', c.image, 'category', c.category, 'screen', c.screen, 'subscription_id', d.subscription_id,
      'device_id', d.device_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'blocked', coalesce(p.blocked, false),
      'cat_on', public.push_cat_on(c.category, coalesce(np.cat_reminders, true), coalesce(np.cat_streak, true),
                                   coalesce(np.cat_friends, true), coalesce(np.cat_announcements, true)))), '[]'::jsonb)
    from pris d
    join public.notification_campaigns c on c.id = d.campaign_id
    left join public.push_subscriptions s on s.id = d.subscription_id
    left join public.profiles p on p.user_id = d.user_id
    left join public.notification_prefs np on np.user_id = d.user_id;
$$;

-- 5. Fonctions existantes complétées à partir de leur définition en base. Déjà fait : rien. Texte attendu absent : tout le
--    script est annulé (rien n'est à moitié installé).
do $$
declare v_def text; v_new text;
begin
  -- Règles automatiques : « a un appareil » devient « joignable ».
  v_def := pg_get_functiondef('public.push_svc_rules_due()'::regprocedure);
  if position('push_reach' in v_def) = 0 then
    v_new := regexp_replace(v_def, '\mu\.subs\s*>\s*0', 'public.push_reach(u.user_id, u.subs)', 'g');
    v_new := regexp_replace(v_new, '\me\.subs\s*=\s*0', 'not public.push_reach(e.user_id, e.subs)', 'g');
    if position('push_reach(u.user_id' in v_new) = 0 or position('push_reach(e.user_id' in v_new) = 0 then
      raise exception 'push_svc_rules_due : texte attendu introuvable, rien n''est changé';
    end if;
    execute v_new;
  end if;

  -- Limite de 2 par jour : une notification partie seulement par e-mail compte aussi.
  v_def := pg_get_functiondef('public.push_day_stats(uuid, text, date)'::regprocedure);
  if position('nuage_mail' in v_def) = 0 then
    v_new := regexp_replace(v_def, 'd\.status\s+in\s*\(\s*''sent''\s*,\s*''pending''\s*,\s*''deferred''\s*\)',
                            '(d.status in (''sent'', ''pending'', ''deferred'') or d.reason = ''nuage_mail'')');
    if v_new = v_def then raise exception 'push_day_stats : texte attendu introuvable, rien n''est changé'; end if;
    execute v_new;
  end if;

  -- Réglages de l'appli : « nuage » = compte relié à nuagepean (l'appli montre alors le lien vers le dashboard).
  v_def := pg_get_functiondef('public.my_push_state(text)'::regprocedure);
  if position('''nuage''' in v_def) = 0 then
    v_new := regexp_replace(v_def, '(''prefs''\s*,\s*json_build_object\s*\()',
      '''nuage'', exists (select 1 from auth.identities i where i.user_id = v_me and i.provider = ''custom:nuagepean''), \1');
    if v_new = v_def then raise exception 'my_push_state : texte attendu introuvable, rien n''est changé'; end if;
    execute v_new;
  end if;
end $$;

-- 6. Droits : serveur seulement (postgres : propriétaire des fonctions qui appellent push_reach).
revoke all on function public.push_nuage_compte(uuid), public.push_svc_nuage(uuid[]), public.push_reach(uuid, integer),
  public.push_svc_due_take(integer) from public, anon, authenticated;
grant execute on function public.push_nuage_compte(uuid), public.push_svc_nuage(uuid[]), public.push_reach(uuid, integer),
  public.push_svc_due_take(integer) to service_role, postgres;
notify pgrst, 'reload schema';

-- 7. Vérification (une ligne, tout à « oui »)
select
  case when position('push_reach' in pg_get_functiondef('public.push_svc_rules_due()'::regprocedure)) > 0
        and position('nuage_mail' in pg_get_functiondef('public.push_day_stats(uuid, text, date)'::regprocedure)) > 0
       then 'oui' else 'NON' end as regles,
  case when position('''nuage''' in pg_get_functiondef('public.my_push_state(text)'::regprocedure)) > 0 then 'oui' else 'NON' end as reglages,
  case when has_function_privilege('service_role', 'public.push_svc_nuage(uuid[])', 'execute')
        and has_function_privilege('postgres', 'public.push_reach(uuid, integer)', 'execute')
        and not has_function_privilege('authenticated', 'public.push_svc_nuage(uuid[])', 'execute')
        and not has_function_privilege('authenticated', 'public.push_svc_due_take(integer)', 'execute')
        and not has_function_privilege('anon', 'public.push_nuage_compte(uuid)', 'execute') then 'oui' else 'NON' end as droits;
