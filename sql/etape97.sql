-- =====================================================================
-- ÉTAPE 97 — Ajouter un ami avec un lien (ou son QR code), même sans Internet
-- À lancer sur la base de Vocab (TrueNAS, conteneur db). Relançable sans danger, sans perte de données.
--
-- Principe : chaque compte a un « lien d'ajout » https://vocab.nuagepean.fr/#ami=<identifiant>.<jeton>.
-- Le jeton (22 caractères au hasard) est créé PAR L'APPAREIL, même hors ligne, puis enregistré ici dès qu'il y a
-- Internet (friend_link_register). Celui qui ouvre le lien est ajouté comme ami TOUT DE SUITE (pas de demande à
-- accepter) par friend_link_use, appelée par son appareil dès qu'il a Internet (l'ajout attend sur l'appareil sinon).
-- Si le jeton n'est pas encore enregistré (le propriétaire a créé son lien hors ligne et n'est pas encore revenu en
-- ligne), une demande d'ami normale est créée avec ce jeton (friendships.link_token) : elle est acceptée toute seule
-- quand l'appareil du propriétaire enregistre le jeton.
-- « Changer de lien » (friend_link_reset) : les anciens liens ne marchent plus (ils envoient une demande normale).
--
--   1. Table friend_links (jeton → compte), lisible et modifiable seulement par les fonctions ci-dessous.
--   2. Colonne friendships.link_token (demande créée par un lien pas encore enregistré).
--   3. Fonctions friend_link_mine, friend_link_register, friend_link_reset, friend_link_use.
-- Rien n'est changé dans les fonctions existantes (friend_send, my_friends, …).
-- =====================================================================

-- 1. Jetons des liens d'ajout.
create table if not exists public.friend_links (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint friend_links_token_check check (token ~ '^[A-Za-z0-9_-]{16,64}$')
);
create index if not exists friend_links_user_idx on public.friend_links (user_id, created_at desc);
alter table public.friend_links enable row level security;
revoke all on table public.friend_links from public, anon, authenticated;
grant all on table public.friend_links to service_role;

-- 2. Demande créée par un lien dont le jeton n'est pas encore enregistré.
alter table public.friendships add column if not exists link_token text;

-- Jeton valable ? (format seulement)
create or replace function public.fr_link_ok(p text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(p, '') ~ '^[A-Za-z0-9_-]{16,64}$' $$;

-- Accepte les demandes reçues par moi qui portent un de mes jetons valables. Renvoie les identifiants ajoutés.
create or replace function public.fr_link_settle(p_me uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare v_ids json;
begin
  with up as (
    update public.friendships f set status = 'accepted', responded_at = now(), link_token = null
     where f.addressee = p_me and f.status = 'pending' and f.link_token is not null
       and exists (select 1 from public.friend_links l where l.token = f.link_token and l.user_id = p_me and l.revoked_at is null)
    returning f.requester)
  select coalesce(json_agg(public.fr_ident(requester) order by public.fr_ident(requester)), '[]'::json) into v_ids from up;
  return v_ids;
end $$;

-- 3a. Mon lien actuel (le plus récent pas retiré), ou null.
create or replace function public.friend_link_mine() returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.fr_me_read(); v_tok text;
begin
  select l.token into v_tok from public.friend_links l
   where l.user_id = v_me and l.revoked_at is null order by l.created_at desc limit 1;
  return json_build_object('token', v_tok, 'identifiant', public.fr_ident(v_me));
end $$;

-- 3b. Enregistre un jeton créé par l'appareil (relançable). 10 jetons actifs au plus par compte (les plus anciens
-- sont retirés). Accepte ensuite les demandes en attente arrivées avec ce jeton.
create or replace function public.friend_link_register(p_token text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.fr_me_write(); r public.friend_links;
begin
  if not public.fr_link_ok(p_token) then raise exception 'jeton invalide' using errcode = 'P0001', hint = 'bad_token'; end if;
  select * into r from public.friend_links where token = p_token;
  if r.token is not null and r.user_id <> v_me then raise exception 'jeton déjà pris' using errcode = 'P0001', hint = 'taken'; end if;
  if r.token is not null and r.revoked_at is not null then raise exception 'lien retiré' using errcode = 'P0001', hint = 'revoked'; end if;
  if r.token is null then
    insert into public.friend_links (token, user_id) values (p_token, v_me) on conflict (token) do nothing;
    if not found then raise exception 'jeton déjà pris' using errcode = 'P0001', hint = 'taken'; end if;
  end if;
  update public.friend_links set revoked_at = now()
   where user_id = v_me and revoked_at is null
     and token not in (select token from public.friend_links where user_id = v_me and revoked_at is null order by created_at desc limit 10);
  return json_build_object('token', p_token, 'identifiant', public.fr_ident(v_me), 'accepted', public.fr_link_settle(v_me));
end $$;

-- 3c. Changer de lien : tous mes jetons sont retirés, le nouveau est enregistré.
create or replace function public.friend_link_reset(p_token text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.fr_me_write();
begin
  if not public.fr_link_ok(p_token) then raise exception 'jeton invalide' using errcode = 'P0001', hint = 'bad_token'; end if;
  if exists (select 1 from public.friend_links where token = p_token) then raise exception 'jeton déjà pris' using errcode = 'P0001', hint = 'taken'; end if;
  update public.friend_links set revoked_at = now() where user_id = v_me and revoked_at is null;
  return public.friend_link_register(p_token);
end $$;

-- 3d. J'ai ouvert le lien de p_identifiant. Résultat : accepted (amis tout de suite), already (déjà amis),
-- waiting (lien pas encore enregistré : demande envoyée, acceptée toute seule plus tard), sent (lien retiré :
-- demande normale). Erreurs (hint) comme friend_send : notfound, self, you_blocked, unavailable, limit.
create or replace function public.friend_link_use(p_identifiant text, p_token text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.fr_me_write();
  v_ident text := lower(regexp_replace(coalesce(p_identifiant, ''), '\s+', '', 'g'));
  v_other uuid; v_link text; v_valid boolean; v_known boolean; r public.friendships;
begin
  select p.user_id into v_other from public.profiles p where p.identifiant = v_ident;
  if v_other is null then raise exception 'identifiant introuvable' using errcode = 'P0001', hint = 'notfound'; end if;
  if v_other = v_me then raise exception 'impossible de s''ajouter soi-même' using errcode = 'P0001', hint = 'self'; end if;
  select l.revoked_at is null into v_valid from public.friend_links l where l.token = p_token and l.user_id = v_other;
  v_known := v_valid is not null;   -- jeton déjà enregistré pour ce compte (valable ou retiré)
  v_valid := coalesce(v_valid, false);
  -- jeton inconnu (au bon format, pas pris par un autre compte) : gardé sur la demande, accepté plus tard
  v_link := case when not v_known and public.fr_link_ok(p_token)
                  and not exists (select 1 from public.friend_links l where l.token = p_token) then p_token end;
  perform public.fr_lock(v_me, v_other);
  select * into r from public.friendships f
   where least(f.requester, f.addressee) = least(v_me, v_other) and greatest(f.requester, f.addressee) = greatest(v_me, v_other)
   for update;
  if r.id is not null then
    if r.status = 'blocked' then
      if r.requester = v_me or r.blocked_both then raise exception 'vous avez bloqué ce compte' using errcode = 'P0001', hint = 'you_blocked'; end if;
      raise exception 'demande impossible' using errcode = 'P0001', hint = 'unavailable';
    elsif r.status = 'accepted' then
      return json_build_object('result', 'already', 'id', r.id, 'user_id', v_other, 'identifiant', v_ident);
    elsif r.status = 'pending' and (v_valid or r.requester = v_other) then   -- lien valable, ou il m'avait déjà demandé
      update public.friendships set status = 'accepted', responded_at = now(), link_token = null where id = r.id;
      return json_build_object('result', 'accepted', 'id', r.id, 'user_id', v_other, 'identifiant', v_ident);
    elsif r.status = 'pending' then   -- ma demande déjà envoyée : le jeton y est ajouté
      update public.friendships set link_token = coalesce(v_link, link_token) where id = r.id;
      return json_build_object('result', case when coalesce(v_link, r.link_token) is not null then 'waiting' else 'sent' end,
                               'id', r.id, 'user_id', v_other, 'identifiant', v_ident);
    end if;
  end if;
  if v_valid then
    if r.id is not null then
      update public.friendships set requester = v_me, addressee = v_other, status = 'accepted', blocked_both = false,
             created_at = now(), responded_at = now(), link_token = null where id = r.id;
    else
      insert into public.friendships (requester, addressee, status, responded_at) values (v_me, v_other, 'accepted', now()) returning * into r;
    end if;
    return json_build_object('result', 'accepted', 'id', r.id, 'user_id', v_other, 'identifiant', v_ident);
  end if;
  if (select count(*) from public.friendships f where f.requester = v_me and f.status = 'pending') >= 20 then
    raise exception '20 demandes en attente au maximum' using errcode = 'P0001', hint = 'limit';
  end if;
  if r.id is not null then
    update public.friendships set requester = v_me, addressee = v_other, status = 'pending', blocked_both = false,
           created_at = now(), responded_at = null, link_token = v_link where id = r.id;
  else
    insert into public.friendships (requester, addressee, link_token) values (v_me, v_other, v_link) returning * into r;
  end if;
  return json_build_object('result', case when v_link is not null then 'waiting' else 'sent' end,
                           'id', r.id, 'user_id', v_other, 'identifiant', v_ident);
end $$;

-- Droits : comptes connectés seulement.
revoke all on function public.fr_link_ok(text) from public, anon, authenticated;
revoke all on function public.fr_link_settle(uuid) from public, anon, authenticated;
grant execute on function public.fr_link_ok(text) to service_role;
grant execute on function public.fr_link_settle(uuid) to service_role;
revoke all on function public.friend_link_mine() from public, anon;
revoke all on function public.friend_link_register(text) from public, anon;
revoke all on function public.friend_link_reset(text) from public, anon;
revoke all on function public.friend_link_use(text, text) from public, anon;
grant execute on function public.friend_link_mine() to authenticated, service_role;
grant execute on function public.friend_link_register(text) to authenticated, service_role;
grant execute on function public.friend_link_reset(text) to authenticated, service_role;
grant execute on function public.friend_link_use(text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
