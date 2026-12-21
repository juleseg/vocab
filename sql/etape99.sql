-- =====================================================================
-- ÉTAPE 99 — Préparer Vocab pour l'administration depuis le dashboard nuagepean (étape 2a)
-- À lancer sur la base de Vocab (TrueNAS, conteneur db). Relançable sans danger, sans perte de données.
-- Rien n'est supprimé de l'admin de l'appli : on AJOUTE des fonctions côté serveur pour ce qui se faisait dans le
-- navigateur, pour que le dashboard (JWT HS256 signé avec le JWT_SECRET de Vocab, sub = admin) puisse tout faire par
-- /rest/v1/rpc/<nom>.
--
-- Données d'un compte (user_data) : l'appli les découpe en morceaux (settings, folders, lists, history, streak, xp,
-- hard, tips, progres, tombs, sentences, stories:<liste>, cards:<liste>:<n>, sharedprogress:<U>[:<n>], proposals:<n>,
-- resume:<n>, index). Fonctions internes (jamais appelables par un compte) :
--   vd_assemble(rows) / vd_read(user)  : morceaux → données (= Storage.unpackRows de l'appli, sans normalizeData)
--   vd_pack(data, identifiant)         : données → morceaux (= Storage.packRows / split de l'appli)
--   vd_write(user, rows)               : écrit les morceaux et supprime les clés absentes (= Supa.writeRows)
--   vd_langs, vd_cards, vd_card_text, vd_uid, vd_empty, vd_add_learning, vd_num
-- Fonctions pour le dashboard (SECURITY DEFINER, search_path '', EXECUTE à authenticated seulement) :
--   1 admin_log  2 admin_account_export  3 admin_account_import  4 admin_account_items  5 admin_account_copy
--   6 admin_template_send  7 admin_account_content  8 admin_account_list
--   9 admin_push_templates / _template_save / _template_delete / admin_push_segments / _segment_save / _segment_delete
--   10 admin_dict_image_plan   11 admin_msg_target / admin_msg_send : {all: true} (déjà accepté, vérifié)
--   11 bis dash_tz plus rapide   12 backup_svc_assemble (fonction backup, action extract)
--   14 cleanup_daily_svc + cron vocab-cleanup-daily
-- =====================================================================

-- ---------------------------------------------------------------------
-- Outils internes
-- ---------------------------------------------------------------------
create or replace function public.vd_num(p jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'number' then (p #>> '{}')::numeric else 0 end;
$$;

create or replace function public.vd_is_lang(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p = any (array['fr', 'ko', 'en', 'it', 'es', 'de', 'pt', 'ja', 'zh']), false);
$$;

-- Identifiant comme uid() de l'appli : temps en base 36 + 6 caractères au hasard.
create or replace function public.vd_uid() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_n bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_a text := '0123456789abcdefghijklmnopqrstuvwxyz';
  v_s text := '';
  i integer;
begin
  while v_n > 0 loop v_s := substr(v_a, (v_n % 36)::integer + 1, 1) || v_s; v_n := v_n / 36; end loop;
  for i in 1..6 loop v_s := v_s || substr(v_a, floor(random() * 36)::integer + 1, 1); end loop;
  return v_s;
end $$;

-- Données vides (compte qui n'a encore rien enregistré) : l'appli complète le reste à la lecture (normalizeData).
create or replace function public.vd_empty() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('version', 10, 'updatedAt', 0, 'settings', '{}'::jsonb, 'folders', '[]'::jsonb, 'lists', '[]'::jsonb,
    'cards', '[]'::jsonb, 'history', '[]'::jsonb, 'proposals', '[]'::jsonb, 'rejected', '[]'::jsonb, 'lastCheckAt', 0,
    'checkedSig', '{}'::jsonb, 'aiResume', null);
$$;

-- Morceaux [{key, data}] → données (Storage.unpackRows + assemble de l'appli). null si pas d'index.
create or replace function public.vd_assemble(p_rows jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  m jsonb;
  idx jsonb;
  s jsonb;
  k text;
  v jsonb;
  u text;
  v_cards jsonb := '[]';
  v_props jsonb := '[]';
  v_ids jsonb := '[]';
  v_sig jsonb := '{}';
  v_stories jsonb := '{}';
  v_sp jsonb := '{}';
  v_sent jsonb := '[]';
  v_out jsonb;
begin
  select coalesce(jsonb_object_agg(r ->> 'key', r -> 'data'), '{}'::jsonb) into m
    from jsonb_array_elements(case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end) r
   where jsonb_typeof(r) = 'object' and r ? 'key';
  if not m ? 'index' then return null; end if;
  idx := case when jsonb_typeof(m -> 'index') = 'object' then m -> 'index' else '{}'::jsonb end;
  s := case when jsonb_typeof(m -> 'settings') = 'object' then m -> 'settings' else '{}'::jsonb end;
  for k in select regexp_replace(x, '^user:[^:]*:', '')
             from jsonb_array_elements_text(case when jsonb_typeof(idx -> 'keys') = 'array' then idx -> 'keys' else '[]'::jsonb end)
                  with ordinality t(x, n) order by n loop
    if not m ? k then continue; end if;
    v := m -> k;
    if k like 'cards:%' then
      if jsonb_typeof(v -> 'cards') = 'array' then v_cards := v_cards || (v -> 'cards'); end if;
      if jsonb_typeof(v -> 'sig') = 'object' then v_sig := v_sig || (v -> 'sig'); end if;
    elsif k like 'proposals:%' then
      if jsonb_typeof(v) = 'array' then v_props := v_props || v; end if;
    elsif k like 'resume:%' then
      if jsonb_typeof(v) = 'array' then v_ids := v_ids || v; end if;
    elsif k = 'sentences' then
      v_sent := case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end;
    elsif k like 'stories:%' then
      v_stories := v_stories || jsonb_build_object(substr(k, 9), case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end);
    elsif k like 'sharedprogress:%' and jsonb_typeof(v) = 'object' then
      u := split_part(substr(k, 16), ':', 1);
      v_sp := v_sp || jsonb_build_object(u, coalesce(v_sp -> u, '{}'::jsonb) || v);
    end if;
  end loop;
  -- Même carte dans deux morceaux (étape 89) : une seule, la plus récemment modifiée (m), sinon la dernière lue.
  select coalesce(jsonb_agg(e order by n), '[]'::jsonb) into v_cards from (
    select e, n, row_number() over (partition by coalesce(e ->> 'id', 'sans-id:' || n) order by public.vd_num(e -> 'm') desc, n desc) rk
      from jsonb_array_elements(v_cards) with ordinality t(e, n)) z
   where rk = 1;
  v_out := jsonb_build_object(
    'version', case when jsonb_typeof(s -> 'version') = 'number' then s -> 'version' else '1'::jsonb end,
    'updatedAt', case when jsonb_typeof(idx -> 'updatedAt') = 'number' then idx -> 'updatedAt' else '0'::jsonb end,
    'settings', s -> 'settings', 'rejected', s -> 'rejected', 'lastCheckAt', s -> 'lastCheckAt',
    'folders', case when jsonb_typeof(m -> 'folders') = 'array' then m -> 'folders' else '[]'::jsonb end,
    'lists', case when jsonb_typeof(m -> 'lists') = 'array' then m -> 'lists' else '[]'::jsonb end,
    'history', case when jsonb_typeof(m -> 'history') = 'array' then m -> 'history' else '[]'::jsonb end,
    'streak', m -> 'streak', 'xp', m -> 'xp', 'hard', m -> 'hard', 'tips', m -> 'tips', 'progres', m -> 'progres', 'tombs', m -> 'tombs',
    'cards', v_cards, 'proposals', v_props, 'checkedSig', v_sig,
    'aiResume', case when coalesce(s -> 'aiResume' ->> 'kind', '') <> ''
                     then jsonb_build_object('kind', s -> 'aiResume' -> 'kind', 'ids', v_ids) end,
    'sharedProgress', v_sp, 'stories', v_stories, 'sentences', v_sent);
  -- Clés absentes de l'appli (undefined) : pas dans le fichier (aiResume reste, null comme dans l'export de l'appli).
  return (select jsonb_object_agg(e.key, e.value) from jsonb_each(v_out) e where e.value <> 'null'::jsonb or e.key = 'aiResume');
end $$;

create or replace function public.vd_read(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.vd_assemble((select coalesce(jsonb_agg(jsonb_build_object('key', d.key, 'data', d.data)), '[]'::jsonb)
                               from public.user_data d where d.user_id = p_user));
$$;

-- Données → morceaux [{key, data}], index en dernier (Storage.packRows de l'appli, préfixe user:<identifiant>:).
create or replace function public.vd_pack(p_data jsonb, p_ident text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  d jsonb := case when jsonb_typeof(p_data) = 'object' then p_data else public.vd_empty() end;
  v_pre text := 'user:' || coalesce(p_ident, '') || ':';
  v_rows jsonb := '[]';
  v_keys jsonb := '[]';
  v_ids jsonb := case when jsonb_typeof(d -> 'aiResume' -> 'ids') = 'array' then d -> 'aiResume' -> 'ids' else '[]'::jsonb end;
  v_sh text[];
  v_lists text[];
  v_sigs jsonb := case when jsonb_typeof(d -> 'checkedSig') = 'object' then d -> 'checkedSig' else '{}'::jsonb end;
  v_h jsonb; v_p jsonb; v_t jsonb;
  r record;
  v_lid text := null;
  v_n integer := 0;
  v_cur jsonb := '[]';
  v_sig jsonb := '{}';
  v_bytes integer := 0;
  v_b integer;
  v_i integer;
  v_len integer;
  u text;
  v_sp jsonb;
  v_ent jsonb;
begin
  -- settings, folders, lists, history, streak (toujours) ; xp, hard, tips, progres, tombs, sentences (si non vides)
  v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'settings', 'data', jsonb_build_object(
    'version', d -> 'version', 'settings', d -> 'settings', 'updatedAt', d -> 'updatedAt', 'rejected', d -> 'rejected',
    'lastCheckAt', d -> 'lastCheckAt',
    'aiResume', case when coalesce(d -> 'aiResume' ->> 'kind', '') <> ''
                     then jsonb_build_object('kind', d -> 'aiResume' -> 'kind', 'total', jsonb_array_length(v_ids)) end)));
  v_rows := v_rows || jsonb_build_array(
    jsonb_build_object('key', 'folders', 'data', case when jsonb_typeof(d -> 'folders') = 'array' then d -> 'folders' else '[]'::jsonb end),
    jsonb_build_object('key', 'lists', 'data', case when jsonb_typeof(d -> 'lists') = 'array' then d -> 'lists' else '[]'::jsonb end),
    jsonb_build_object('key', 'history', 'data', case when jsonb_typeof(d -> 'history') = 'array' then d -> 'history' else '[]'::jsonb end));
  if d -> 'streak' is not null and d -> 'streak' <> 'null'::jsonb then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'streak', 'data', d -> 'streak'));
  end if;
  if d -> 'xp' is not null and d -> 'xp' <> 'null'::jsonb then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'xp', 'data', d -> 'xp'));
  end if;
  v_h := d -> 'hard';
  if jsonb_typeof(v_h) = 'object' and ((jsonb_typeof(v_h -> 'w') = 'object' and v_h -> 'w' <> '{}'::jsonb)
                                       or (jsonb_typeof(v_h -> 'c') = 'array' and jsonb_array_length(v_h -> 'c') > 0)) then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'hard', 'data', v_h));
  end if;
  if jsonb_typeof(d -> 'tips') = 'object' and d -> 'tips' <> '{}'::jsonb then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'tips', 'data', d -> 'tips'));
  end if;
  v_p := d -> 'progres';
  if jsonb_typeof(v_p) = 'object' and ((jsonb_typeof(v_p -> 'l') = 'array' and jsonb_array_length(v_p -> 'l') > 0)
       or (jsonb_typeof(v_p -> 'f') = 'object' and v_p -> 'f' <> '{}'::jsonb)
       or coalesce(v_p -> 'm', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb, '0'::jsonb, '""'::jsonb)
       or coalesce(v_p -> 's', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb, '0'::jsonb, '""'::jsonb)) then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'progres', 'data', v_p));
  end if;
  v_t := d -> 'tombs';
  if jsonb_typeof(v_t) = 'object' and exists (select 1 from unnest(array['c', 'l', 'f']) x
                                               where jsonb_typeof(v_t -> x) = 'object' and v_t -> x <> '{}'::jsonb) then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'tombs', 'data', v_t));
  end if;
  if jsonb_typeof(d -> 'sentences') = 'array' and jsonb_array_length(d -> 'sentences') > 0 then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'sentences', 'data', d -> 'sentences'));
  end if;
  -- histoires : un morceau par liste existante
  select coalesce(array_agg(e ->> 'id'), '{}') into v_lists
    from jsonb_array_elements(case when jsonb_typeof(d -> 'lists') = 'array' then d -> 'lists' else '[]'::jsonb end) e;
  if jsonb_typeof(d -> 'stories') = 'object' then
    select v_rows || coalesce(jsonb_agg(jsonb_build_object('key', 'stories:' || s.key, 'data', s.value)), '[]'::jsonb) into v_rows
      from jsonb_each(d -> 'stories') s
     where s.key = any (v_lists) and jsonb_typeof(s.value) = 'array' and jsonb_array_length(s.value) > 0;
  end if;
  -- cartes par liste (sauf listes communes), morceaux de 200 cartes et 150 Ko au plus
  select coalesce(array_agg(e ->> 'id'), '{}') into v_sh
    from jsonb_array_elements(case when jsonb_typeof(d -> 'lists') = 'array' then d -> 'lists' else '[]'::jsonb end) e
   where jsonb_typeof(e -> 'shared' -> 'id') = 'string' and e -> 'shared' ->> 'id' <> '';
  for r in select c.e, coalesce(c.e ->> 'listId', 'undefined') as lid, c.n
             from (select e, n, min(n) over (partition by coalesce(e ->> 'listId', 'undefined')) as first
                     from jsonb_array_elements(case when jsonb_typeof(d -> 'cards') = 'array' then d -> 'cards' else '[]'::jsonb end)
                          with ordinality t(e, n)) c
            where not coalesce(c.e ->> 'listId' = any (v_sh), false)
            order by c.first, c.n loop
    if v_lid is distinct from r.lid then
      if jsonb_array_length(v_cur) > 0 then
        v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'cards:' || v_lid || ':' || v_n, 'data', jsonb_build_object('cards', v_cur, 'sig', v_sig)));
      end if;
      v_lid := r.lid; v_n := 0; v_cur := '[]'; v_sig := '{}'; v_bytes := 0;
    end if;
    v_b := octet_length(r.e::text) + 40;
    if jsonb_array_length(v_cur) > 0 and (jsonb_array_length(v_cur) >= 200 or v_bytes + v_b > 150 * 1024) then
      v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'cards:' || v_lid || ':' || v_n, 'data', jsonb_build_object('cards', v_cur, 'sig', v_sig)));
      v_n := v_n + 1; v_cur := '[]'; v_sig := '{}'; v_bytes := 0;
    end if;
    v_cur := v_cur || jsonb_build_array(r.e); v_bytes := v_bytes + v_b;
    if v_sigs ? (r.e ->> 'id') then v_sig := v_sig || jsonb_build_object(r.e ->> 'id', v_sigs -> (r.e ->> 'id')); end if;
  end loop;
  if jsonb_array_length(v_cur) > 0 then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'cards:' || v_lid || ':' || v_n, 'data', jsonb_build_object('cards', v_cur, 'sig', v_sig)));
  end if;
  -- progression sur les listes communes : 2000 cartes par morceau
  for u in select x.u from (select e -> 'shared' ->> 'id' as u, min(n) as n
                              from jsonb_array_elements(case when jsonb_typeof(d -> 'lists') = 'array' then d -> 'lists' else '[]'::jsonb end)
                                   with ordinality t(e, n)
                             where jsonb_typeof(e -> 'shared' -> 'id') = 'string' and e -> 'shared' ->> 'id' <> ''
                             group by 1) x order by x.n loop
    v_sp := case when jsonb_typeof(d -> 'sharedProgress' -> u) = 'object' then d -> 'sharedProgress' -> u else '{}'::jsonb end;
    v_i := 0;
    loop
      select jsonb_object_agg(e.key, e.value) into v_ent
        from (select key, value, row_number() over (order by key) rn from jsonb_each(v_sp)) e
       where e.rn > v_i * 2000 and e.rn <= (v_i + 1) * 2000;
      exit when v_ent is null;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'sharedprogress:' || u || case when v_i > 0 then ':' || v_i else '' end, 'data', v_ent));
      v_i := v_i + 1;
    end loop;
  end loop;
  -- propositions (500 par morceau), complétion en pause (2000 ids par morceau)
  v_len := case when jsonb_typeof(d -> 'proposals') = 'array' then jsonb_array_length(d -> 'proposals') else 0 end;
  v_i := 0;
  while v_i * 500 < v_len loop
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'proposals:' || v_i, 'data',
      (select jsonb_agg(e order by n) from jsonb_array_elements(d -> 'proposals') with ordinality t(e, n) where n > v_i * 500 and n <= (v_i + 1) * 500)));
    v_i := v_i + 1;
  end loop;
  v_len := jsonb_array_length(v_ids);
  v_i := 0;
  while v_i * 2000 < v_len loop
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('key', 'resume:' || v_i, 'data',
      (select jsonb_agg(e order by n) from jsonb_array_elements(v_ids) with ordinality t(e, n) where n > v_i * 2000 and n <= (v_i + 1) * 2000)));
    v_i := v_i + 1;
  end loop;
  select coalesce(jsonb_agg(to_jsonb(v_pre || (r2 ->> 'key')) order by n), '[]'::jsonb) into v_keys
    from jsonb_array_elements(v_rows) with ordinality t(r2, n);
  return v_rows || jsonb_build_array(jsonb_build_object('key', 'index', 'data',
    jsonb_build_object('v', 2, 'updatedAt', coalesce(d -> 'updatedAt', '0'::jsonb), 'keys', v_keys)));
end $$;

-- Écrit les morceaux d'un compte et supprime ses clés absentes. → {written, deleted}
create or replace function public.vd_write(p_user uuid, p_rows jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_w integer;
  v_d integer;
begin
  insert into public.user_data (user_id, key, data)
  select p_user, r ->> 'key', r -> 'data' from jsonb_array_elements(p_rows) r
  on conflict (user_id, key) do update set data = excluded.data
   where public.user_data.data is distinct from excluded.data;
  get diagnostics v_w = row_count;
  delete from public.user_data u
   where u.user_id = p_user and u.key not in (select r ->> 'key' from jsonb_array_elements(p_rows) r);
  get diagnostics v_d = row_count;
  return jsonb_build_object('written', v_w, 'deleted', v_d);
end $$;

-- Langues d'une liste (resolveLangs de l'appli) : levels = [dossier, liste] ; → {target, support[]}
create or replace function public.vd_langs(p_settings jsonb, p_levels jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  st jsonb := case when jsonb_typeof(p_settings) = 'object' then p_settings else '{}'::jsonb end;
  v_target text;
  v_ov jsonb := null;
  v_appui text;
  v_ui text;
  v_sup jsonb := '[]';
  o jsonb;
begin
  select x ->> 'lang' into v_target
    from jsonb_array_elements(case when jsonb_typeof(st -> 'learning') = 'array' then st -> 'learning' else '[]'::jsonb end)
         with ordinality t(x, n)
   where public.vd_is_lang(case when jsonb_typeof(x) = 'object' then x ->> 'lang' else x #>> '{}' end)
   order by n limit 1;
  if v_target is null then
    select case when jsonb_typeof(x) = 'object' then x ->> 'lang' else x #>> '{}' end into v_target
      from jsonb_array_elements(case when jsonb_typeof(st -> 'learning') = 'array' then st -> 'learning' else '[]'::jsonb end)
           with ordinality t(x, n)
     where public.vd_is_lang(case when jsonb_typeof(x) = 'object' then x ->> 'lang' else x #>> '{}' end)
     order by n limit 1;
  end if;
  if v_target is null then v_target := case when public.vd_is_lang(st ->> 'defaultTarget') then st ->> 'defaultTarget' else 'fr' end; end if;
  for o in select e from jsonb_array_elements(case when jsonb_typeof(p_levels) = 'array' then p_levels else '[]'::jsonb end) e loop
    if jsonb_typeof(o) <> 'object' then continue; end if;
    if public.vd_is_lang(o ->> 'target') then v_target := o ->> 'target'; end if;
    if o ? 'support' and (o -> 'support' = 'null'::jsonb or public.vd_is_lang(o ->> 'support')) then v_ov := o -> 'support'; end if;
  end loop;
  if v_ov is not null then v_appui := v_ov #>> '{}';
  else
    select x ->> 'support' into v_appui
      from jsonb_array_elements(case when jsonb_typeof(st -> 'learning') = 'array' then st -> 'learning' else '[]'::jsonb end) x
     where jsonb_typeof(x) = 'object' and x ->> 'lang' = v_target limit 1;
  end if;
  v_ui := case when public.vd_is_lang(st ->> 'uiLang') then st ->> 'uiLang' else 'fr' end;
  if v_ui <> v_target then v_sup := v_sup || to_jsonb(v_ui); end if;
  if public.vd_is_lang(v_appui) and v_appui <> v_target and v_appui <> v_ui then v_sup := v_sup || to_jsonb(v_appui); end if;
  return jsonb_build_object('target', v_target, 'support', v_sup);
end $$;

-- Ajoute une langue apprise au profil d'un compte (addLearningTo de l'appli).
create or replace function public.vd_add_learning(p_data jsonb, p_code text) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when p_data is null or not public.vd_is_lang(p_code) or coalesce(jsonb_typeof(p_data -> 'settings' -> 'learning'), '') <> 'array'
         or jsonb_array_length(p_data -> 'settings' -> 'learning') = 0
         or exists (select 1 from jsonb_array_elements(p_data -> 'settings' -> 'learning') x
                     where (case when jsonb_typeof(x) = 'object' then x ->> 'lang' else x #>> '{}' end) = p_code)
      then p_data
    else jsonb_set(p_data, '{settings,learning}', (p_data -> 'settings' -> 'learning') || jsonb_build_array(jsonb_build_object('lang', p_code, 'support', null)))
  end;
$$;

-- Recto / verso lisibles d'une carte (cardTitle / cardSubtitle de l'appli, sans les noms traduits des temps).
create or replace function public.vd_card_text(c jsonb, p_type text, p_lg jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case p_type
    when 'conj' then jsonb_build_object('front', concat_ws(' — ', nullif(c ->> 'verb', ''), nullif(c ->> 'tense', ''), nullif(c ->> 'person', ''))
                       , 'back', concat_ws(' · ', nullif(btrim(split_part(coalesce(c ->> 'answer', ''), '/', 1)), ''), nullif(c ->> 'translation', '')))
    when 'cloze' then jsonb_build_object('front', coalesce(c ->> 'sentence', ''), 'back', coalesce(c ->> 'answer', ''))
    when 'fix' then jsonb_build_object('front', coalesce(c ->> 'wrong', ''), 'back', coalesce(c ->> 'correct', ''))
    when 'rule' then jsonb_build_object('front', coalesce(c ->> 'title', ''), 'back', left(coalesce(c ->> 'body', ''), 300))
    else jsonb_build_object('front', coalesce(c -> 'terms' ->> (p_lg ->> 'target'), ''),
           'back', coalesce((select string_agg(c -> 'terms' ->> x, ' · ' order by n)
                               from jsonb_array_elements_text(coalesce(p_lg -> 'support', '[]'::jsonb)) with ordinality t(x, n)
                              where btrim(coalesce(c -> 'terms' ->> x, '')) <> ''), ''))
  end;
$$;

-- Cartes d'un compte avec leur liste, langue, boîte, compteurs, recto / verso.
create or replace function public.vd_cards(p_d jsonb)
returns table (pos bigint, id text, list_id text, list_name text, type text, box integer, seen numeric, correct numeric, wrong numeric,
               lang text, tense text, front text, back text, missing jsonb, card jsonb)
language sql stable set search_path = '' as $$
  with st as (select coalesce(p_d -> 'settings', '{}'::jsonb) s),
  f as (select e ->> 'id' as id, e from jsonb_array_elements(case when jsonb_typeof(p_d -> 'folders') = 'array' then p_d -> 'folders' else '[]'::jsonb end) e),
  l as (select distinct on (le ->> 'id') le ->> 'id' as id, le ->> 'name' as name,
               public.vd_langs((select s from st), jsonb_build_array(coalesce((select f.e from f where f.id = le ->> 'folderId' limit 1), 'null'::jsonb), le)) as lg
          from jsonb_array_elements(case when jsonb_typeof(p_d -> 'lists') = 'array' then p_d -> 'lists' else '[]'::jsonb end) le),
  c as (select e, n, case when e ->> 'type' in ('vocab', 'conj', 'cloze', 'fix', 'rule') then e ->> 'type' else 'vocab' end as ty
          from jsonb_array_elements(case when jsonb_typeof(p_d -> 'cards') = 'array' then p_d -> 'cards' else '[]'::jsonb end) with ordinality t(e, n)
         where jsonb_typeof(e) = 'object')
  select c.n, c.e ->> 'id', c.e ->> 'listId', l.name, c.ty,
         least(5, greatest(0, round(public.vd_num(c.e -> 'box'))))::integer,
         public.vd_num(c.e -> 'stats' -> 'seen'), public.vd_num(c.e -> 'stats' -> 'correct'), public.vd_num(c.e -> 'stats' -> 'wrong'),
         case when c.ty = 'vocab' then l.lg ->> 'target' else coalesce(nullif(c.e ->> 'lang', ''), l.lg ->> 'target') end,
         case when c.ty = 'conj' then c.e ->> 'tense' end,
         public.vd_card_text(c.e, c.ty, l.lg) ->> 'front', public.vd_card_text(c.e, c.ty, l.lg) ->> 'back',
         case when c.ty = 'vocab' and l.id is not null then
           (select coalesce(jsonb_agg(x order by k), '[]'::jsonb)
              from jsonb_array_elements_text(jsonb_build_array(l.lg ->> 'target') || (l.lg -> 'support')) with ordinality t(x, k)
             where btrim(coalesce(c.e -> 'terms' ->> x, '')) = '')
         else '[]'::jsonb end,
         c.e
    from c left join l on l.id = c.e ->> 'listId';
$$;

-- Rien de tout cela n'est appelable par un compte.
revoke all on function public.vd_num(jsonb), public.vd_is_lang(text), public.vd_uid(), public.vd_empty(), public.vd_assemble(jsonb),
  public.vd_read(uuid), public.vd_pack(jsonb, text), public.vd_write(uuid, jsonb), public.vd_langs(jsonb, jsonb),
  public.vd_add_learning(jsonb, text), public.vd_card_text(jsonb, text, jsonb), public.vd_cards(jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. admin_log : une ligne activity_log pour l'admin / un modérateur (kind admin_*)
-- ---------------------------------------------------------------------
create or replace function public.admin_log(p_kind text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := lower(btrim(coalesce(p_kind, '')));
begin
  if auth.uid() is null or not public.mod_any() then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  if v_kind !~ '^admin_[a-z0-9_]{1,33}$' then
    raise exception 'type invalide (admin_…)' using errcode = 'P0001', hint = 'log_kind';
  end if;
  insert into public.activity_log (user_id, kind, data)
  values (auth.uid(), v_kind, case when jsonb_typeof(p_data) = 'object' then p_data else '{}'::jsonb end);
end $$;

-- ---------------------------------------------------------------------
-- 2. admin_account_export : le fichier « Exporter les données » (données assemblées depuis user_data)
-- ---------------------------------------------------------------------
create or replace function public.admin_account_export(p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_d jsonb;
begin
  perform public.perm_guard('accounts.data');
  if not public.mod_target_ok(p_user) and p_user is distinct from auth.uid() then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  if not exists (select 1 from public.profiles where user_id = p_user) then
    raise exception 'compte introuvable' using errcode = 'P0001', hint = 'gone';
  end if;
  v_d := public.vd_read(p_user);
  if v_d is null then raise exception 'aucune donnée' using errcode = 'P0001', hint = 'no_data'; end if;
  insert into public.activity_log (user_id, kind, data)
  values (auth.uid(), 'admin_export', jsonb_build_object('target', public.fr_ident(p_user), 'via', 'dashboard'));
  return v_d;
end $$;

-- ---------------------------------------------------------------------
-- 3. admin_account_import : remplace les données du compte par le fichier (UPSERT des morceaux, DELETE des absents)
-- ---------------------------------------------------------------------
create or replace function public.admin_account_import(p_user uuid, p_file jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ident text;
  v_d jsonb := p_file;
  v_res jsonb;
begin
  perform public.perm_guard('accounts.import');
  if not public.mod_target_ok(p_user) then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  select identifiant into v_ident from public.profiles where user_id = p_user;
  if v_ident is null then raise exception 'compte introuvable' using errcode = 'P0001', hint = 'gone'; end if;
  if coalesce(jsonb_typeof(v_d), '') <> 'object' or coalesce(jsonb_typeof(v_d -> 'cards'), '') <> 'array' or coalesce(jsonb_typeof(v_d -> 'lists'), '') <> 'array' then
    raise exception 'fichier invalide (cards et lists attendus)' using errcode = 'P0001', hint = 'import_bad';
  end if;
  v_d := v_d || jsonb_build_object('updatedAt', (extract(epoch from clock_timestamp()) * 1000)::bigint);
  v_res := public.vd_write(p_user, public.vd_pack(v_d, v_ident));
  insert into public.activity_log (user_id, kind, data)
  values (auth.uid(), 'admin_import', jsonb_build_object('target', v_ident, 'cards', jsonb_array_length(v_d -> 'cards'), 'via', 'dashboard'));
  return v_res;
end $$;

-- ---------------------------------------------------------------------
-- 4. admin_account_items : dossiers et listes d'un compte (avec nombre de cartes)
-- ---------------------------------------------------------------------
create or replace function public.admin_account_items(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_d jsonb;
begin
  if p_user is distinct from auth.uid() then perform public.perm_guard('accounts.see'); end if;
  if auth.uid() is null then raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied'; end if;
  v_d := coalesce(public.vd_read(p_user), public.vd_empty());
  return (
    with f as (select e, n from jsonb_array_elements(v_d -> 'folders') with ordinality t(e, n)),
    l as (select e, n from jsonb_array_elements(v_d -> 'lists') with ordinality t(e, n)),
    cnt as (select e ->> 'listId' as lid, count(*) as c from jsonb_array_elements(v_d -> 'cards') e group by 1),
    li as (select l.e ->> 'id' as id, l.e ->> 'folderId' as fid, public.vd_num(l.e -> 'order') as ord, l.n,
                  jsonb_build_object('id', l.e ->> 'id', 'name', coalesce(l.e ->> 'name', ''), 'cards', coalesce(cnt.c, 0),
                    'shared', coalesce(jsonb_typeof(l.e -> 'shared' -> 'id') = 'string', false)) as o
             from l left join cnt on cnt.lid = l.e ->> 'id')
    select jsonb_build_object(
      'folders', coalesce((select jsonb_agg(jsonb_build_object('id', f.e ->> 'id', 'name', coalesce(f.e ->> 'name', ''),
                   'lists', coalesce((select jsonb_agg(li.o order by li.ord, li.n) from li where li.fid = f.e ->> 'id'), '[]'::jsonb))
                   order by public.vd_num(f.e -> 'order'), f.n) from f), '[]'::jsonb),
      'lists', coalesce((select jsonb_agg(li.o order by li.ord, li.n) from li
                          where li.fid is null or not exists (select 1 from f where f.e ->> 'id' = li.fid)), '[]'::jsonb)));
end $$;

-- ---------------------------------------------------------------------
-- 5. admin_account_copy : copie de dossiers / listes vers un autre compte (cartes sans progression ni image)
--    Un dossier coché emporte toutes ses listes (comme la case du dossier dans l'appli).
-- ---------------------------------------------------------------------
create or replace function public.admin_account_copy(p_from uuid, p_to uuid, p_folders text[], p_lists text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_src jsonb;
  v_out jsonb;
  v_ident text;
  v_from_ident text;
  v_now bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_fo numeric;
  v_lo numeric;
  v_fmap jsonb := '{}';
  v_lmap jsonb := '{}';
  v_idmap jsonb := '{}';
  v_new jsonb := '[]';
  v_lists text[];
  v_acct jsonb;
  f jsonb;
  l jsonb;
  c jsonb;
  nf jsonb;
  nl jsonb;
  nc jsonb;
  v_pf jsonb;
  v_tg text;
  v_n integer := 0;
begin
  perform public.perm_guard('accounts.copy');
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'comptes invalides' using errcode = 'P0001', hint = 'same';
  end if;
  if not public.mod_target_ok(p_to) or (p_from <> auth.uid() and not public.mod_target_ok(p_from)) then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  select identifiant into v_ident from public.profiles where user_id = p_to;
  select identifiant into v_from_ident from public.profiles where user_id = p_from;
  if v_ident is null or v_from_ident is null then raise exception 'compte introuvable' using errcode = 'P0001', hint = 'gone'; end if;
  v_src := public.vd_read(p_from);
  if v_src is null or jsonb_array_length(v_src -> 'lists') = 0 then raise exception 'aucune donnée' using errcode = 'P0001', hint = 'no_data'; end if;
  v_out := coalesce(public.vd_read(p_to), public.vd_empty());
  v_acct := public.vd_langs(v_src -> 'settings', '[]'::jsonb);
  select coalesce(max(public.vd_num(e -> 'order')), 0) into v_fo from jsonb_array_elements(v_out -> 'folders') e;
  select coalesce(max(public.vd_num(e -> 'order')), 0) into v_lo from jsonb_array_elements(v_out -> 'lists') e;
  -- listes choisies + listes des dossiers choisis
  select coalesce(array_agg(distinct e ->> 'id'), '{}') into v_lists
    from jsonb_array_elements(v_src -> 'lists') e
   where e ->> 'id' = any (coalesce(p_lists, '{}')) or e ->> 'folderId' = any (coalesce(p_folders, '{}'));
  for f in select e from jsonb_array_elements(v_src -> 'folders') e where e ->> 'id' = any (coalesce(p_folders, '{}')) loop
    v_tg := case when public.vd_is_lang(f ->> 'target') then f ->> 'target' else v_acct ->> 'target' end;
    v_fo := v_fo + 1;
    nf := jsonb_build_object('id', public.vd_uid(), 'name', coalesce(f ->> 'name', ''), 'order', v_fo, 'target', v_tg);
    v_out := public.vd_add_learning(v_out, v_tg);
    v_out := jsonb_set(v_out, '{folders}', (v_out -> 'folders') || jsonb_build_array(nf));
    v_fmap := v_fmap || jsonb_build_object(f ->> 'id', nf ->> 'id');
  end loop;
  for l in select e from jsonb_array_elements(v_src -> 'lists') e where e ->> 'id' = any (v_lists) loop
    v_lo := v_lo + 1;
    nl := jsonb_build_object('id', public.vd_uid(), 'name', coalesce(l ->> 'name', ''),
      'folderId', case when l ->> 'folderId' is not null and v_fmap ? (l ->> 'folderId') then v_fmap -> (l ->> 'folderId') else 'null'::jsonb end,
      'order', v_lo, 'createdAt', v_now);
    if public.vd_is_lang(l ->> 'target') then
      nl := nl || jsonb_build_object('target', l ->> 'target');
    elsif nl -> 'folderId' = 'null'::jsonb then
      select e into v_pf from jsonb_array_elements(v_src -> 'folders') e where e ->> 'id' = l ->> 'folderId' limit 1;
      nl := nl || jsonb_build_object('target', public.vd_langs(v_src -> 'settings', jsonb_build_array(coalesce(v_pf, 'null'::jsonb), l)) ->> 'target');
    end if;
    if l ? 'support' and (l -> 'support' = 'null'::jsonb or public.vd_is_lang(l ->> 'support')) then
      nl := nl || jsonb_build_object('support', l -> 'support');
    end if;
    if nl ? 'target' then v_out := public.vd_add_learning(v_out, nl ->> 'target'); end if;
    v_out := jsonb_set(v_out, '{lists}', (v_out -> 'lists') || jsonb_build_array(nl));
    v_lmap := v_lmap || jsonb_build_object(l ->> 'id', nl ->> 'id');
  end loop;
  for c in select e from jsonb_array_elements(v_src -> 'cards') e where v_lmap ? (e ->> 'listId') loop
    nc := (c - 'progress' - 'image') || jsonb_build_object('id', public.vd_uid() || v_n, 'listId', v_lmap -> (c ->> 'listId'),
      'box', 0, 'dueAt', v_now, 'stats', jsonb_build_object('seen', 0, 'correct', 0, 'wrong', 0, 'lastSeen', null));
    v_idmap := v_idmap || jsonb_build_object(c ->> 'id', nc ->> 'id');
    v_new := v_new || jsonb_build_array(nc);
    v_n := v_n + 1;
  end loop;
  -- lien vers la règle copiée
  select coalesce(jsonb_agg(case when e ->> 'ruleId' is not null and v_idmap ? (e ->> 'ruleId')
                                 then jsonb_set(e, '{ruleId}', v_idmap -> (e ->> 'ruleId')) else e end order by n), '[]'::jsonb)
    into v_new from jsonb_array_elements(v_new) with ordinality t(e, n);
  v_out := jsonb_set(v_out, '{cards}', (v_out -> 'cards') || v_new) || jsonb_build_object('updatedAt', v_now);
  perform public.vd_write(p_to, public.vd_pack(v_out, v_ident));
  insert into public.activity_log (user_id, kind, data)
  values (auth.uid(), 'admin_copy', jsonb_build_object('target', v_ident, 'from', v_from_ident, 'folders', (select count(*) from jsonb_object_keys(v_fmap)),
          'lists', (select count(*) from jsonb_object_keys(v_lmap)), 'cards', v_n, 'via', 'dashboard'));
  return jsonb_build_object('folders', (select count(*) from jsonb_object_keys(v_fmap)), 'lists', (select count(*) from jsonb_object_keys(v_lmap)), 'cards', v_n);
end $$;

-- ---------------------------------------------------------------------
-- 6. admin_template_send : envoi d'une liste ou d'un dossier modèle (données du compte appelant) à des comptes
--    p_folder = nom du dossier de destination (réutilisé s'il existe chez le compte, même nom sans la casse,
--    sinon créé) ; null ou vide = sans dossier. Déjà reçu : seulement les cartes jamais reçues (dans la liste déjà
--    reçue si elle existe encore). Chaque envoi : admin_template_record_send + journal admin_template_send.
-- ---------------------------------------------------------------------
create or replace function public.admin_template_send(p_kind text, p_item text, p_users uuid[], p_folder text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.perm_guard('accounts.copy');
  v_src jsonb := public.vd_read(auth.uid());
  v_name text;
  v_folder_lg jsonb := null;
  v_tlists jsonb;          -- [{id, name, target}]
  v_tcards jsonb;          -- cartes du modèle
  v_dest text := nullif(btrim(coalesce(p_folder, '')), '');
  v_rows jsonb := '[]';
  u uuid;
  v_ident text;
  v_out jsonb;
  v_r record;
  v_has_r boolean;
  v_prev_cards jsonb;
  v_prev_lists jsonb;
  v_fid text;
  v_fid_set boolean;
  v_now bigint;
  v_idmap jsonb;
  v_new jsonb;
  v_lmap jsonb;
  v_cmap jsonb;
  v_nc integer;
  v_nl integer;
  l jsonb;
  c jsonb;
  nc jsonb;
  v_lid text;
  v_cards jsonb;
  v_ord numeric;
  v_k integer;
  v_hint text;
begin
  if p_kind not in ('folder', 'list') or coalesce(p_item, '') = '' then
    raise exception 'modèle invalide' using errcode = 'P0001', hint = 'template';
  end if;
  if not exists (select 1 from public.template_marks m where m.owner = v_me and m.kind = p_kind and m.item_id = p_item) then
    raise exception 'modèle introuvable' using errcode = 'P0001', hint = 'template';
  end if;
  if v_src is null then raise exception 'modèle introuvable' using errcode = 'P0001', hint = 'template'; end if;
  if p_kind = 'folder' then
    select f.e ->> 'name', public.vd_langs(v_src -> 'settings', jsonb_build_array(f.e)) into v_name, v_folder_lg
      from jsonb_array_elements(v_src -> 'folders') f(e) where f.e ->> 'id' = p_item;
    select coalesce(jsonb_agg(jsonb_build_object('id', e ->> 'id', 'name', coalesce(e ->> 'name', ''),
             'target', public.vd_langs(v_src -> 'settings', jsonb_build_array(
               (select x from jsonb_array_elements(v_src -> 'folders') x where x ->> 'id' = p_item), e)) ->> 'target')
             order by public.vd_num(e -> 'order'), n), '[]'::jsonb) into v_tlists
      from jsonb_array_elements(v_src -> 'lists') with ordinality t(e, n) where e ->> 'folderId' = p_item;
  else
    select coalesce(e ->> 'name', ''), jsonb_build_array(jsonb_build_object('id', e ->> 'id', 'name', coalesce(e ->> 'name', ''),
             'target', public.vd_langs(v_src -> 'settings', jsonb_build_array(
               coalesce((select x from jsonb_array_elements(v_src -> 'folders') x where x ->> 'id' = e ->> 'folderId'), 'null'::jsonb), e)) ->> 'target'))
      into v_name, v_tlists
      from jsonb_array_elements(v_src -> 'lists') e where e ->> 'id' = p_item limit 1;
  end if;
  if v_name is null then raise exception 'modèle introuvable' using errcode = 'P0001', hint = 'template'; end if;
  select coalesce(jsonb_agg(e order by n), '[]'::jsonb) into v_tcards
    from jsonb_array_elements(v_src -> 'cards') with ordinality t(e, n)
   where e ->> 'listId' in (select x ->> 'id' from jsonb_array_elements(v_tlists) x);
  if jsonb_array_length(v_tcards) = 0 then
    raise exception 'modèle vide' using errcode = 'P0001', hint = 'template_empty';
  end if;

  foreach u in array coalesce(p_users, '{}') loop
    v_ident := null;
    begin
      select identifiant into v_ident from public.profiles where user_id = u;
      if v_ident is null then raise exception 'compte introuvable' using errcode = 'P0001', hint = 'gone'; end if;
      if u = v_me then raise exception 'pas à soi-même' using errcode = 'P0001', hint = 'self'; end if;
      if not public.mod_target_ok(u) then raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied'; end if;
      -- ce que ce compte a déjà reçu (comme admin_template_received)
      select (array_agg(s.folder_id order by s.sent_at desc))[1] as folder_id, count(*) as n into v_r
        from public.template_sends s
       where s.template_owner = v_me and s.template_kind = p_kind and s.template_id = p_item and s.target_user = u;
      v_has_r := v_r.n > 0;
      select coalesce(jsonb_object_agg(e.key, e.value order by s.sent_at), '{}'::jsonb) into v_prev_lists
        from public.template_sends s cross join lateral jsonb_each(s.list_map) e
       where s.template_owner = v_me and s.template_kind = p_kind and s.template_id = p_item and s.target_user = u;
      select coalesce(jsonb_object_agg(e.key, e.value order by s.sent_at), '{}'::jsonb) into v_prev_cards
        from public.template_sends s cross join lateral jsonb_each(s.card_map) e
       where s.template_owner = v_me and s.template_kind = p_kind and s.template_id = p_item and s.target_user = u;
      v_out := coalesce(public.vd_read(u), public.vd_empty());
      v_now := (extract(epoch from clock_timestamp()) * 1000)::bigint;
      v_fid := null; v_fid_set := false;
      v_idmap := v_prev_cards; v_new := '[]'; v_lmap := '{}'; v_cmap := '{}'; v_nc := 0; v_nl := 0; v_k := 0;
      for l in select e from jsonb_array_elements(v_tlists) e loop
        select coalesce(jsonb_agg(e order by n), '[]'::jsonb) into v_cards
          from jsonb_array_elements(v_tcards) with ordinality t(e, n)
         where e ->> 'listId' = l ->> 'id' and not v_prev_cards ? (e ->> 'id');
        v_lid := null;
        if v_prev_lists ? (l ->> 'id') and exists (select 1 from jsonb_array_elements(v_out -> 'lists') x where x ->> 'id' = v_prev_lists ->> (l ->> 'id')) then
          v_lid := v_prev_lists ->> (l ->> 'id');
        end if;
        if jsonb_array_length(v_cards) = 0 and (v_has_r or v_lid is not null) then continue; end if;
        if v_lid is null then
          -- dossier de destination (choisi une seule fois)
          if not v_fid_set then
            v_fid_set := true;
            if v_has_r and v_r.folder_id is not null and exists (select 1 from jsonb_array_elements(v_out -> 'folders') x where x ->> 'id' = v_r.folder_id) then
              v_fid := v_r.folder_id;
            elsif v_dest is null then
              v_fid := null;
            else
              select x ->> 'id' into v_fid from jsonb_array_elements(v_out -> 'folders') x
               where lower(btrim(coalesce(x ->> 'name', ''))) = lower(v_dest) limit 1;
              if v_fid is null then
                select coalesce(max(public.vd_num(x -> 'order')), -1) + 1 into v_ord from jsonb_array_elements(v_out -> 'folders') x;
                v_fid := public.vd_uid() || 'f';
                v_out := jsonb_set(v_out, '{folders}', (v_out -> 'folders') || jsonb_build_array(
                  jsonb_build_object('id', v_fid, 'name', left(v_dest, 80), 'order', v_ord)
                  || case when v_folder_lg is not null then jsonb_build_object('target', v_folder_lg ->> 'target') else '{}'::jsonb end));
                if v_folder_lg is not null then v_out := public.vd_add_learning(v_out, v_folder_lg ->> 'target'); end if;
              end if;
            end if;
          end if;
          select coalesce(max(public.vd_num(x -> 'order')), -1) + 1 into v_ord from jsonb_array_elements(v_out -> 'lists') x
           where (x ->> 'folderId') is not distinct from v_fid;
          v_lid := public.vd_uid() || 'l' || v_nl;
          v_out := jsonb_set(v_out, '{lists}', (v_out -> 'lists') || jsonb_build_array(jsonb_build_object(
            'id', v_lid, 'name', l ->> 'name', 'folderId', v_fid, 'order', v_ord, 'createdAt', v_now, 'target', l ->> 'target')));
          v_out := public.vd_add_learning(v_out, l ->> 'target');
          v_nl := v_nl + 1;
          v_lmap := v_lmap || jsonb_build_object(l ->> 'id', v_lid);
        end if;
        for c in select e from jsonb_array_elements(v_cards) e loop
          nc := (c - 'progress' - 'image') || jsonb_build_object('id', public.vd_uid() || v_k, 'listId', v_lid,
            'box', 0, 'dueAt', v_now, 'stats', jsonb_build_object('seen', 0, 'correct', 0, 'wrong', 0, 'lastSeen', null));
          v_k := v_k + 1;
          v_new := v_new || jsonb_build_array(nc);
          v_idmap := v_idmap || jsonb_build_object(c ->> 'id', nc ->> 'id');
          v_cmap := v_cmap || jsonb_build_object(c ->> 'id', nc ->> 'id');
          v_nc := v_nc + 1;
        end loop;
      end loop;
      if v_has_r and v_nc = 0 and v_nl = 0 then
        v_rows := v_rows || jsonb_build_array(jsonb_build_object('user_id', u, 'identifiant', v_ident, 'status', 'already', 'new_cards', 0, 'error', null));
        continue;
      end if;
      select coalesce(jsonb_agg(case when e ->> 'ruleId' is not null and v_idmap ? (e ->> 'ruleId')
                                     then jsonb_set(e, '{ruleId}', v_idmap -> (e ->> 'ruleId')) else e end order by n), '[]'::jsonb)
        into v_new from jsonb_array_elements(v_new) with ordinality t(e, n);
      v_out := jsonb_set(v_out, '{cards}', (v_out -> 'cards') || v_new) || jsonb_build_object('updatedAt', v_now);
      perform public.vd_write(u, public.vd_pack(v_out, v_ident));
      if not v_fid_set and v_has_r and exists (select 1 from jsonb_array_elements(v_out -> 'folders') x where x ->> 'id' = v_r.folder_id) then
        v_fid := v_r.folder_id;
      end if;
      perform public.admin_template_record_send(p_kind, p_item, v_name, u, case when v_has_r then 'new_only' else 'full' end,
        v_fid, v_lmap, v_cmap, v_nc, v_nl);
      insert into public.activity_log (user_id, kind, data)
      values (v_me, 'admin_template_send', jsonb_build_object('target', v_ident, 'template', left(v_name, 60),
              'mode', case when v_has_r then 'new_only' else 'full' end, 'cards', v_nc, 'lists', v_nl, 'via', 'dashboard'));
      v_rows := v_rows || jsonb_build_array(jsonb_build_object('user_id', u, 'identifiant', v_ident, 'status', 'sent', 'new_cards', v_nc, 'error', null));
    exception when others then
      get stacked diagnostics v_hint = pg_exception_hint;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object('user_id', u, 'identifiant', v_ident, 'status', 'error', 'new_cards', 0,
        'error', left(sqlerrm || case when coalesce(v_hint, '') <> '' then ' (' || v_hint || ')' else '' end, 200)));
    end;
  end loop;
  return jsonb_build_object('rows', v_rows);
end $$;

-- ---------------------------------------------------------------------
-- 7. admin_account_content : partie « Contenu » et « Difficultés » de la fiche (fcCompute de l'appli)
-- ---------------------------------------------------------------------
create or replace function public.admin_account_content(p_user uuid, p_tz text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_d jsonb;
  v_shared integer;
begin
  perform public.perm_guard('accounts.data');
  if not public.mod_target_ok(p_user) and p_user is distinct from auth.uid() then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  v_d := public.vd_read(p_user);
  if v_d is null then return null; end if;
  select (select count(*) from public.shared_lists l where l.owner = p_user and l.folder is null)
       + (select count(*) from public.shared_list_members m where m.user_id = p_user and m.role <> 'owner')
    into v_shared;
  return (
    with c as (select * from public.vd_cards(v_d))
    select jsonb_build_object(
      'folders', jsonb_array_length(v_d -> 'folders'),
      'lists', jsonb_array_length(v_d -> 'lists'),
      'cards', (select count(*) from c),
      'to_complete', (select count(*) from c where jsonb_array_length(c.missing) > 0),
      'to_validate', jsonb_array_length(v_d -> 'proposals'),
      'shared_lists', v_shared,
      'by_type_box', (select coalesce(jsonb_agg(jsonb_build_object('type', x.type, 'box', x.box, 'n', x.n)
                        order by array_position(array['vocab', 'conj', 'cloze', 'fix', 'rule'], x.type), x.box), '[]'::jsonb)
                        from (select c.type, c.box, count(*) as n from c group by 1, 2) x),
      'by_lang', (select coalesce(jsonb_agg(jsonb_build_object('lang', x.lang, 'n', x.n) order by x.n desc, x.lang), '[]'::jsonb)
                    from (select c.lang, count(*) as n from c where c.lang is not null group by 1) x),
      'most_failed', (select coalesce(jsonb_agg(jsonb_build_object('list', x.list_name, 'front', x.front, 'back', x.back,
                        'fails', x.wrong, 'seen', x.seen, 'type', x.type, 'id', x.id) order by x.wrong desc, x.seen desc, x.pos), '[]'::jsonb)
                        from (select * from c where c.wrong > 0 order by c.wrong desc, c.seen desc, c.pos limit 20) x),
      'conj_failed', (select coalesce(jsonb_agg(jsonb_build_object('tense', x.tense, 'lang', x.lang, 'fails', x.wrong, 'seen', x.seen,
                        'correct', x.correct, 'cards', x.n) order by x.wrong desc, x.seen desc), '[]'::jsonb)
                        from (select c.lang, c.tense, count(*) as n, sum(c.seen) as seen, sum(c.correct) as correct, sum(c.wrong) as wrong
                                from c where c.type = 'conj' and coalesce(c.tense, '') <> '' group by 1, 2 having sum(c.wrong) > 0
                               order by 6 desc, 4 desc limit 10) x),
      'stuck_box0', (select coalesce(jsonb_agg(jsonb_build_object('list', x.list_name, 'front', x.front, 'back', x.back, 'seen', x.seen,
                       'type', x.type, 'id', x.id) order by x.seen desc, x.pos), '[]'::jsonb)
                       from (select * from c where c.box = 0 and c.seen >= 5 and c.correct = 0 order by c.seen desc, c.pos limit 100) x),
      'stuck_total', (select count(*) from c where c.box = 0 and c.seen >= 5 and c.correct = 0),
      'list_index', (select coalesce(jsonb_agg(jsonb_build_object('id', l.e ->> 'id', 'name', coalesce(l.e ->> 'name', ''),
                       'cards', (select count(*) from c where c.list_id = l.e ->> 'id'),
                       'folder', (select f ->> 'name' from jsonb_array_elements(v_d -> 'folders') f where f ->> 'id' = l.e ->> 'folderId' limit 1))
                       order by l.n), '[]'::jsonb)
                       from jsonb_array_elements(v_d -> 'lists') with ordinality l(e, n)))
  );
end $$;

-- ---------------------------------------------------------------------
-- 8. admin_account_list : cartes d'une liste du compte (lecture seule)
-- ---------------------------------------------------------------------
create or replace function public.admin_account_list(p_user uuid, p_list text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_d jsonb;
  v_l jsonb;
begin
  perform public.perm_guard('accounts.data');
  if not public.mod_target_ok(p_user) and p_user is distinct from auth.uid() then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  v_d := public.vd_read(p_user);
  select e into v_l from jsonb_array_elements(coalesce(v_d -> 'lists', '[]'::jsonb)) e where e ->> 'id' = p_list limit 1;
  if v_l is null then raise exception 'liste introuvable' using errcode = 'P0001', hint = 'gone'; end if;
  return (
    select jsonb_build_object(
      'list', jsonb_build_object('id', v_l ->> 'id', 'name', coalesce(v_l ->> 'name', ''),
              'shared', coalesce(jsonb_typeof(v_l -> 'shared' -> 'id') = 'string', false),
              'langs', public.vd_langs(v_d -> 'settings', jsonb_build_array(
                 coalesce((select f from jsonb_array_elements(v_d -> 'folders') f where f ->> 'id' = v_l ->> 'folderId' limit 1), 'null'::jsonb), v_l))),
      'cards', coalesce(jsonb_agg(jsonb_build_object(
          'id', c.id, 'front', c.front, 'back', c.back, 'type', c.type, 'box', c.box, 'lang', c.lang,
          'seen', c.seen, 'correct', c.correct, 'wrong', c.wrong, 'due_at', c.card -> 'dueAt', 'missing', c.missing,
          'terms', c.card -> 'terms', 'examples', c.card -> 'examples', 'tense', c.tense)
          || (select coalesce(jsonb_object_agg(k, c.card -> k), '{}'::jsonb)
                from unnest(array['verb', 'person', 'answer', 'translation', 'note', 'sentence', 'hint', 'explanation', 'wrong', 'correct', 'title', 'body']) k
               where c.card ? k and c.type <> 'vocab')
          order by c.pos), '[]'::jsonb))
      from public.vd_cards(v_d) c where c.list_id = p_list);
end $$;

-- ---------------------------------------------------------------------
-- 9. Modèles et ciblages de notifications (avant : écriture directe dans les tables)
-- ---------------------------------------------------------------------
create or replace function public.push_template_obj(t public.notification_templates) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'builtin', t.builtin, 'category', t.category, 'title', t.title, 'body', t.body,
    'screen', t.screen, 'image', t.image, 'updated_at', t.updated_at);
$$;
revoke all on function public.push_template_obj(public.notification_templates) from public, anon, authenticated;

create or replace function public.admin_push_templates()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.perm_guard('notif.see');
  return (select coalesce(jsonb_agg(public.push_template_obj(t) order by t.builtin is null, t.created_at), '[]'::jsonb)
            from public.notification_templates t);
end $$;

create or replace function public.admin_push_template_save(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.perm_guard('notif.send');
  t public.notification_templates;
  v_old public.notification_templates;
  v_lang text;
  v_title jsonb := '{}';
  v_body jsonb := '{}';
begin
  if coalesce(jsonb_typeof(p), '') <> 'object' then raise exception 'données invalides' using errcode = 'P0001', hint = 'np_bad'; end if;
  foreach v_lang in array array['ko', 'fr', 'en'] loop
    if btrim(coalesce(p -> 'title' ->> v_lang, '')) <> '' then v_title := v_title || jsonb_build_object(v_lang, btrim(p -> 'title' ->> v_lang)); end if;
    if btrim(coalesce(p -> 'body' ->> v_lang, '')) <> '' then v_body := v_body || jsonb_build_object(v_lang, btrim(p -> 'body' ->> v_lang)); end if;
  end loop;
  if btrim(coalesce(p ->> 'name', '')) = '' then raise exception 'nom obligatoire' using errcode = 'P0001', hint = 'np_name'; end if;
  if coalesce(p ->> 'category', 'announcements') not in ('reminders', 'streak', 'friends', 'announcements')
     or coalesce(p ->> 'screen', 'home') not in ('home', 'review', 'lists', 'pending', 'stats', 'friends')
     or (coalesce(p ->> 'image', '') <> '' and (p ->> 'image') !~ '^https://\S+$') then
    raise exception 'données invalides' using errcode = 'P0001', hint = 'np_bad';
  end if;
  if p_id is null then
    insert into public.notification_templates (name, category, screen, image, title, body, created_by)
    values (left(btrim(p ->> 'name'), 120), coalesce(p ->> 'category', 'announcements'), coalesce(p ->> 'screen', 'home'),
            nullif(btrim(coalesce(p ->> 'image', '')), ''), v_title, v_body, v_me)
    returning * into t;
  else
    select * into v_old from public.notification_templates where id = p_id for update;
    if v_old.id is null then raise exception 'modèle introuvable' using errcode = 'P0001', hint = 'np_gone'; end if;
    if v_old.builtin is not null then raise exception 'modèle fourni : pas modifiable ici' using errcode = 'P0001', hint = 'np_builtin'; end if;
    update public.notification_templates set name = left(btrim(p ->> 'name'), 120), category = coalesce(p ->> 'category', 'announcements'),
      screen = coalesce(p ->> 'screen', 'home'), image = nullif(btrim(coalesce(p ->> 'image', '')), ''), title = v_title, body = v_body
     where id = p_id returning * into t;
  end if;
  insert into public.activity_log (user_id, kind, data)
  values (v_me, 'admin_push', jsonb_build_object('action', case when p_id is null then 'template_create' else 'template_edit' end,
          'name', left(t.name, 60), 'via', 'dashboard'));
  return public.push_template_obj(t);
end $$;

create or replace function public.admin_push_template_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.perm_guard('notif.send');
  t public.notification_templates;
begin
  select * into t from public.notification_templates where id = p_id;
  if t.id is null then return false; end if;
  if t.builtin is not null then raise exception 'modèle fourni : pas supprimable' using errcode = 'P0001', hint = 'np_builtin'; end if;
  delete from public.notification_templates where id = p_id;
  insert into public.activity_log (user_id, kind, data)
  values (v_me, 'admin_push', jsonb_build_object('action', 'template_delete', 'name', left(t.name, 60), 'via', 'dashboard'));
  return true;
end $$;

create or replace function public.admin_push_segments()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_perm_any(array['notif.see', 'msg.send']) then
    raise exception 'action non autorisée' using errcode = '42501', hint = 'mod_denied';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'builtin', s.builtin, 'filter', s.filter,
            'updated_at', s.updated_at) order by s.created_at), '[]'::jsonb) from public.notification_segments s);
end $$;

create or replace function public.admin_push_segment_save(p_id uuid, p_name text, p_filter jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.perm_guard('notif.send');
  s public.notification_segments;
begin
  if p_id is null then
    if btrim(coalesce(p_name, '')) = '' then raise exception 'nom obligatoire' using errcode = 'P0001', hint = 'np_name'; end if;
    insert into public.notification_segments (name, filter, created_by)
    values (left(btrim(p_name), 120), case when jsonb_typeof(p_filter) = 'object' then p_filter else '{}'::jsonb end, v_me)
    returning * into s;
  else
    select * into s from public.notification_segments where id = p_id for update;
    if s.id is null then raise exception 'ciblage introuvable' using errcode = 'P0001', hint = 'np_gone'; end if;
    -- ciblage fourni : le nom reste (comme dans l'appli), seul le filtre change
    if s.builtin is null and btrim(coalesce(p_name, '')) = '' then raise exception 'nom obligatoire' using errcode = 'P0001', hint = 'np_name'; end if;
    update public.notification_segments set
      name = case when s.builtin is null then left(btrim(p_name), 120) else name end,
      filter = case when jsonb_typeof(p_filter) = 'object' then p_filter else '{}'::jsonb end
     where id = p_id returning * into s;
  end if;
  insert into public.activity_log (user_id, kind, data)
  values (v_me, 'admin_push', jsonb_build_object('action', case when p_id is null then 'segment_create' else 'segment_edit' end,
          'name', left(s.name, 60), 'via', 'dashboard'));
  return jsonb_build_object('id', s.id, 'name', s.name, 'builtin', s.builtin, 'filter', s.filter, 'updated_at', s.updated_at);
end $$;

create or replace function public.admin_push_segment_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.perm_guard('notif.send');
  s public.notification_segments;
begin
  select * into s from public.notification_segments where id = p_id;
  if s.id is null then return false; end if;
  if s.builtin is not null then raise exception 'ciblage fourni : pas supprimable' using errcode = 'P0001', hint = 'np_builtin'; end if;
  delete from public.notification_segments where id = p_id;
  insert into public.activity_log (user_id, kind, data)
  values (v_me, 'admin_push', jsonb_build_object('action', 'segment_delete', 'name', left(s.name, 60), 'via', 'dashboard'));
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 10. admin_dict_image_plan : la copie Storage à faire avant admin_dict_image_decide(id, true, to)
--     POST /storage/v1/object/copy {bucketId: bucket, sourceKey: from, destinationKey: to} avec le JWT de l'admin
--     (RLS storage : img_can_read(from) par dict.see, img_can_write(common/…) par dict.decide).
-- ---------------------------------------------------------------------
create or replace function public.admin_dict_image_plan(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.dict_images;
  v_a text := 'abcdefghijklmnopqrstuvwxyz0123456789';
  v_name text := '';
  i integer;
begin
  perform public.perm_guard('dict.decide');
  select * into r from public.dict_images where id = p_id;
  if r.id is null or r.status <> 'pending' then
    raise exception 'proposition déjà traitée' using errcode = 'P0001', hint = 'img_done';
  end if;
  for i in 1..12 loop v_name := v_name || substr(v_a, floor(random() * 36)::integer + 1, 1); end loop;
  return jsonb_build_object('bucket', 'card-images', 'from', r.path,
    'to', 'common/' || r.sense_id::text || '/' || v_name || case when r.path like '%.jpg' then '.jpg' else '.webp' end,
    'old_path', (select common_path from public.dict_images where sense_id = r.sense_id and status = 'accepted' limit 1));
end $$;

-- ---------------------------------------------------------------------
-- 11. Messages à « tous » : p_filter = {all: true} (même chose que {} : comptes non bloqués, admins exclus par
--     msg_targets). Rien à changer : push_users ignore la clé all. Vérifié par le test ci-dessous.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 11 bis. dash_tz (REMPLACÉE) : même résultat, sans lire pg_timezone_names (lent : sur le NAS, push_users appelait
--     dash_tz plusieurs fois par compte → admin_msg_target / admin_push_target dépassaient les 8 s de PostgREST).
--     Fuseau valide (Europe/Paris, Asia/Seoul, UTC…) : rendu tel quel ; vide, inconnu ou bizarre : 'UTC'.
-- ---------------------------------------------------------------------
create or replace function public.dash_tz(p_tz text) returns text
language plpgsql stable set search_path = '' as $$
begin
  if coalesce(p_tz, '') = '' or length(p_tz) > 64 or p_tz !~ '^[A-Za-z][A-Za-z0-9_+/-]*$' then return 'UTC'; end if;
  perform now() at time zone p_tz;
  return p_tz;
exception when others then
  return 'UTC';
end $$;

-- ---------------------------------------------------------------------
-- 12. Fonction backup, action extract : données d'un compte au format de admin_account_export (service seulement)
-- ---------------------------------------------------------------------
create or replace function public.backup_svc_assemble(p_rows jsonb)
returns jsonb language sql immutable security definer set search_path = '' as $$
  select public.vd_assemble(p_rows);
$$;
revoke all on function public.backup_svc_assemble(jsonb) from public, anon, authenticated;
grant execute on function public.backup_svc_assemble(jsonb) to service_role;

-- ---------------------------------------------------------------------
-- 14. Ménage quotidien (avant : seulement à l'ouverture de l'admin) : journal > 90 jours, contenu Claude > 30 jours
-- ---------------------------------------------------------------------
create or replace function public.cleanup_daily_svc()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_log integer;
  v_claude integer;
begin
  delete from public.activity_log where created_at < now() - interval '90 days';
  get diagnostics v_log = row_count;
  v_claude := public.claude_clear_old_content(null);
  return jsonb_build_object('log', v_log, 'claude', v_claude, 'at', now());
end $$;
revoke all on function public.cleanup_daily_svc() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'vocab-cleanup-daily';
    perform cron.schedule('vocab-cleanup-daily', '20 2 * * *', 'select public.cleanup_daily_svc();');
  else
    raise notice 'pg_cron absent : tâche vocab-cleanup-daily non créée';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Droits : les fonctions du dashboard pour authenticated seulement
-- ---------------------------------------------------------------------
revoke all on function public.admin_log(text, jsonb), public.admin_account_export(uuid), public.admin_account_import(uuid, jsonb),
  public.admin_account_items(uuid), public.admin_account_copy(uuid, uuid, text[], text[]), public.admin_template_send(text, text, uuid[], text),
  public.admin_account_content(uuid, text), public.admin_account_list(uuid, text), public.admin_push_templates(),
  public.admin_push_template_save(uuid, jsonb), public.admin_push_template_delete(uuid), public.admin_push_segments(),
  public.admin_push_segment_save(uuid, text, jsonb), public.admin_push_segment_delete(uuid), public.admin_dict_image_plan(uuid)
  from public, anon;
grant execute on function public.admin_log(text, jsonb), public.admin_account_export(uuid), public.admin_account_import(uuid, jsonb),
  public.admin_account_items(uuid), public.admin_account_copy(uuid, uuid, text[], text[]), public.admin_template_send(text, text, uuid[], text),
  public.admin_account_content(uuid, text), public.admin_account_list(uuid, text), public.admin_push_templates(),
  public.admin_push_template_save(uuid, jsonb), public.admin_push_template_delete(uuid), public.admin_push_segments(),
  public.admin_push_segment_save(uuid, text, jsonb), public.admin_push_segment_delete(uuid), public.admin_dict_image_plan(uuid)
  to authenticated;

notify pgrst, 'reload schema';
