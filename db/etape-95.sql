-- =====================================================================
-- ÉTAPE 95 — Vrais e-mails : connexion par e-mail + mot de passe, codes à 6 chiffres par e-mail
-- À lancer sur la base de Vocab (TrueNAS, conteneur db). Relançable sans danger, sans perte de données.
--
-- Les codes eux-mêmes (création du compte, mot de passe oublié, e-mail ajouté à un ancien compte) sont faits et
-- vérifiés par GoTrue (service auth, réglages GOTRUE_MAILER_* et GOTRUE_SMTP_* de docker-compose.yml, branche truenas).
-- Ce script ne fait que la partie base de données :
--   1. handle_new_user (REMPLACÉE) : l'identifiant d'un nouveau compte vient des métadonnées « identifiant » envoyées
--      à la création (signUp, options.data) ; sans métadonnée valable : partie avant le @, comme avant.
--      Un compte jamais confirmé (code pas saisi) depuis plus d'un jour libère son identifiant : il est supprimé quand
--      quelqu'un d'autre crée un compte avec le même identifiant.
--   2. username_exists (REMPLACÉE) : ne compte plus ces comptes jamais confirmés de plus d'un jour.
--   3. admin_reset_pin (COMPLÉTÉE, le reste de la fonction en place est gardé tel quel) : refusée pour un compte qui a
--      un vrai e-mail (le compte utilise « Mot de passe oublié ») ; erreur P0001, hint has_email.
-- =====================================================================

-- 1. Nouveau compte : identifiant des métadonnées.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'identifiant', '')));
begin
  if v_id !~ '^[a-z0-9-]{2,20}$' then v_id := lower(split_part(new.email, '@', 1)); end if;
  delete from auth.users u using public.profiles p
   where p.user_id = u.id and p.identifiant = v_id and u.id <> new.id
     and u.email_confirmed_at is null and u.created_at < now() - interval '1 day';
  insert into public.profiles (user_id, identifiant) values (new.id, v_id) on conflict (user_id) do nothing;
  return new;
end $$;

-- 2. Identifiant pris ? (les comptes jamais confirmés de plus d'un jour ne comptent pas)
create or replace function public.username_exists(p_identifiant text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join auth.users u on u.id = p.user_id
                  where p.identifiant = lower(trim(p_identifiant))
                    and (u.email_confirmed_at is not null or u.created_at >= now() - interval '1 day'));
$$;

-- 3. admin_reset_pin : contrôle « vrai e-mail » ajouté juste avant la mise à jour du mot de passe, dans la fonction en place (une seule fois).
do $do$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.admin_reset_pin(uuid, text)'::regprocedure);
  if position('has_email' in v_def) = 0 then
    v_def := regexp_replace(v_def, '\mupdate auth\.users\M', $x$if exists (select 1 from auth.users u where u.id = p_user_id and u.email not like '%@vocab.local') then
raise exception 'ce compte a un e-mail : « Mot de passe oublié »' using errcode = 'P0001', hint = 'has_email';
end if;
update auth.users$x$, 'i');
    execute v_def;
  end if;
end $do$;
