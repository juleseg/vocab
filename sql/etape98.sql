-- =====================================================================
-- ÉTAPE 98 — Connexion unique par le dashboard nuagepean (fournisseur OIDC « custom:nuagepean » de GoTrue)
-- À lancer sur la base de Vocab (TrueNAS, conteneur db). Relançable sans danger, sans perte de données.
--
-- Une personne qui arrive par nuagepean avec un e-mail vérifié déjà connu de Vocab retrouve son compte (GoTrue relie
-- l'identité au compte qui a cet e-mail) : rien à faire ici. Avec un e-mail inconnu, GoTrue crée un compte : le
-- déclencheur handle_new_user lui donne un identifiant. Avant cette étape, cet identifiant était la partie avant le @,
-- telle quelle : « jean.dupont » (point refusé) ou un identifiant déjà pris faisaient échouer la création (erreur
-- « Database error saving new user ») et la personne ne pouvait pas entrer.
--
--   1. handle_new_user (REMPLACÉE) : identifiant des métadonnées « identifiant » (création classique, inchangé) ;
--      sinon (nuagepean) : partie avant le @ réduite aux caractères permis (a-z, 0-9, -), 2 à 16 caractères
--      (« membre » si rien ne reste), suivie de 2, 3… si l'identifiant est déjà pris. Le ménage des comptes jamais
--      confirmés de plus d'un jour (étape 95) est gardé.
-- Rien d'autre ne change : RLS, auth.uid(), is_admin(), has_perm() restent la seule vérité.
-- =====================================================================

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'identifiant', '')));
  v_base text;
  v_n integer := 1;
begin
  if v_id !~ '^[a-z0-9-]{2,20}$' then
    v_base := left(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9-]', '', 'g'), 16);
    if length(v_base) < 2 then v_base := 'membre'; end if;
    v_id := v_base;
  end if;
  delete from auth.users u using public.profiles p
   where p.user_id = u.id and p.identifiant = v_id and u.id <> new.id
     and u.email_confirmed_at is null and u.created_at < now() - interval '1 day';
  -- Identifiant fabriqué (pas choisi par la personne) : suffixe 2, 3… s'il est déjà pris.
  if v_base is not null then
    while exists (select 1 from public.profiles p where p.identifiant = v_id and p.user_id <> new.id) loop
      v_n := v_n + 1;
      v_id := v_base || v_n::text;
    end loop;
  end if;
  insert into public.profiles (user_id, identifiant) values (new.id, v_id) on conflict (user_id) do nothing;
  return new;
end $$;
