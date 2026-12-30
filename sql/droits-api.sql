-- =====================================================================================
-- droits-api.sql : DROITS DE L'API (rôles anon et authenticated) SUR LE SCHÉMA public
-- =====================================================================================
-- Pourquoi : pg_dump n'écrit pas les droits retirés à anon / authenticated quand la base d'arrivée les redonne par défaut
-- (droits par défaut de Supabase). Le déménagement du 19/12/2026 les avait donc perdus. Ce script les remet, d'après la base
-- d'origine (lue le 22/12/2026), et ferme par défaut ce qui sera créé ensuite.
--   * visiteur sans compte (anon) : seulement les fonctions de la liste « ouvertes », aucune table ;
--   * compte connecté (authenticated) : pas les fonctions internes, et sur les tables les droits d'origine (le RLS filtre
--     toujours les lignes) ; sans TRUNCATE, REFERENCES, TRIGGER ni MAINTAIN, que l'API n'utilise pas ;
--   * service_role, postgres et claude_file : inchangés.
-- Relançable. Ne touche ni aux données, ni au code des fonctions, ni aux règles RLS. Les objets absents sont ignorés.
-- Nouvelle étape : écrire « revoke all on function … from public, anon, authenticated » puis le grant voulu ; une fonction
-- à ouvrir aux visiteurs s'ajoute à la liste « ouvertes ».
-- =====================================================================================
begin;
set local lock_timeout = '10s';

do $$
declare
  ouvertes constant text[] := string_to_array('app_release_latest app_settings_get username_exists install_required_get app_min_version app_min_version_value app_version_check app_version_gate app_version_ok app_version_seen', ' ');
  internes constant text[] := string_to_array('acct_days activity_game_trg activity_int activity_log_after_insert activity_log_before_insert ann_clean_text app_settings_public_keys backup_cron_call backup_svc_begin backup_svc_finish backup_svc_images backup_svc_orphans backups_admin block_guard card_report_ai_card card_report_ai_cur cheer_day_used cheer_json cheer_vars claude_auto_value claude_clear_old_content claude_last_run_mark claude_proposals_dupes claude_queue_add_result claude_queue_batch claude_queue_finish claude_queue_take claude_report_answer claude_report_batch claude_reports_enqueue claude_reports_on_run claude_reports_value claude_requests_dupes_guard client_error_scrub client_error_vnum client_errors_admin client_errors_svc_alerts dash_game_add dash_streaks dict_bump dict_clean dict_conflict_check dict_conflict_eff dict_conflict_live dict_conflict_members dict_conflict_move dict_conflict_pairs_open dict_conflict_refresh dict_conflict_scan dict_conflict_score dict_conflict_todo_trg dict_conflict_upsert dict_conflict_vals dict_final dict_get_field dict_guard dict_same dict_sense_cards dict_sense_json dict_set_field dict_snapshot dict_use dict_val_json duel_clean_cards duel_expire duel_is_friend duel_json duel_limits duel_make_quiz duel_push_trg duel_usable fr_answer fr_day fr_ident fr_lock fr_me_read fr_me_write fr_monday fr_show fr_streak fr_view friend_feed_snap idea_admin_json idea_clean idea_filter_ok idea_json idea_me idea_push ideas_admin img_used league_rows league_snap mod_alerts_svc mod_alerts_svc_mark mod_log mod_member_editable mod_perms_of mod_perms_svc msg_admin msg_alert_call msg_alert_trg msg_clean msg_cleanup msg_me msg_targets notif_invite_admin notif_invite_check notif_invite_scope notif_reminder_value push_cat_on push_clean_text push_cron_call push_day_stats push_ev_friend push_ev_share push_int push_rule_time_ok push_sched_json push_sched_next push_sched_occurs push_schedule_check push_segment_check push_svc_auto_targets push_svc_claim push_svc_due push_svc_report push_svc_rules_due push_svc_sched_due push_svc_targets push_svc_tick_done push_template_check push_touch push_users sh_acc_blocked sh_friends sh_lang sh_langs sh_owned shared_cards_touch streak_admin_apply streak_effective streak_from_history streak_guard streak_int team_admin team_clean_name team_emojis team_freeze_due team_goal_check team_goal_ensure team_goal_snap team_goal_value team_me team_member_json team_members_trg team_mine team_of team_progress team_score team_week_of ups_touch xp_level'
    -- étapes 97 à 108 et file Claude (déjà fermées par leur script)
    || ' amis_cron_call amis_svc_apply amis_svc_list amis_svc_sub backup_svc_assemble claude_dict_lookup claude_quota_clean_svc claude_quota_cron_call claude_quota_svc_release_all claude_quota_svc_set claude_quota_svc_work claude_quota_trg_del claude_quota_trg_ins cleanup_daily_svc fr_link_ok fr_link_settle journal_collect_svc journal_cron_call journal_svc_add journal_svc_done journal_svc_take journal_trg journal_who push_template_obj vd_add_learning vd_assemble vd_card_text vd_cards vd_empty vd_is_lang vd_langs vd_num vd_pack vd_read vd_uid vd_write push_nuage_compte push_reach push_svc_due_take push_svc_nuage', ' ');
  tables_lues constant text[] := string_to_array('admin_messages admin_threads announcements app_settings backups card_reports cheer_messages cheers claude_proposals client_error_events client_error_quota client_errors dict_proposals dict_usage dict_values dict_versions duels friend_feed friendships idea_rewards ideas league_weeks notif_invite_devices notif_invite_targets notif_invites notification_auto_log notification_campaigns notification_deliveries notification_rules notification_schedules push_events shared_invites shared_list_members shared_lists team_goals team_invites team_members team_rewards team_weeks teams template_marks template_sends', ' ');
  tables_fermees constant text[] := string_to_array('activity_game_counted app_release dict_conflict_ai dict_conflict_cards dict_conflict_proposals dict_conflict_todo dict_conflicts dict_distinct dict_images dict_senses mod_alert_state mod_categories mod_member_categories mod_members push_config'
    || ' claude_quota claude_quota_meta friend_links journal_queue journal_state nuage_amis', ' ');
  r record; v_auth boolean; v_svc boolean; v_droits text;
begin
  -- 1. Fonctions. Le droit PUBLIC disparaît : ceux qui ne l'avaient que par lui (authenticated, service_role) le gardent en clair.
  for r in select p.oid, p.proname::text as nom, p.oid::regprocedure as sig from pg_catalog.pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
              and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_proc'::regclass
                                 and d.objid = p.oid and d.deptype = 'e')
  loop
    v_auth := has_function_privilege('authenticated', r.oid, 'execute') and r.nom <> all (internes);
    v_svc := has_function_privilege('service_role', r.oid, 'execute');
    execute format('revoke all on routine %s from public, anon, authenticated', r.sig);
    if v_auth then execute format('grant execute on routine %s to authenticated', r.sig); end if;
    if v_svc then execute format('grant execute on routine %s to service_role', r.sig); end if;
    if r.nom = any (ouvertes) then execute format('grant execute on routine %s to anon, authenticated', r.sig); end if;
  end loop;

  -- 2. Tables et vues : rien pour anon ; droits d'origine pour authenticated. Une table inconnue ici garde ses droits authenticated.
  for r in select c.oid::regclass as rel, c.relname::text as nom from pg_catalog.pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
  loop
    execute format('revoke all on table %s from public, anon', r.rel);
    v_droits := case
      when r.nom = any (tables_fermees) then ''
      when r.nom = any (tables_lues) then 'select'
      when r.nom in ('activity_daily', 'activity_log', 'announcement_reads', 'devices') then 'select, insert'
      when r.nom in ('notification_prefs', 'shared_cards', 'user_public_stats', 'user_status') then 'select, insert, update'
      when r.nom = 'claude_requests' then 'select, insert, delete'
      when r.nom = 'push_subscriptions' then 'select, delete'
      when r.nom in ('admins', 'notification_segments', 'notification_templates', 'profiles', 'user_data') then 'select, insert, update, delete'
    end;
    if v_droits is not null then
      execute format('revoke all on table %s from authenticated', r.rel);
      if v_droits <> '' then execute format('grant %s on table %s to authenticated', v_droits, r.rel); end if;
    end if;
  end loop;
  if to_regclass('public.dict_senses') is not null then
    grant select (id, created_at, updated_at, version, merged_into) on public.dict_senses to authenticated;
  end if;

  -- 3. Compteurs : rien pour anon.
  for r in select c.oid::regclass as rel from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
  loop
    execute format('revoke all on sequence %s from public, anon', r.rel);
  end loop;

  -- 4. Droits par défaut : ce qui sera créé ne s'ouvre plus tout seul à anon ni authenticated.
  --    (PostgreSQL donne encore EXECUTE à PUBLIC sur une fonction neuve : garder le « revoke … from public » dans chaque étape.)
  for r in select rolname from pg_catalog.pg_roles where rolname in ('postgres', 'supabase_admin')
  loop
    execute format('alter default privileges for role %I in schema public revoke all on functions from anon, authenticated', r.rolname);
    execute format('alter default privileges for role %I in schema public revoke all on tables from anon, authenticated', r.rolname);
    execute format('alter default privileges for role %I in schema public revoke all on sequences from anon, authenticated', r.rolname);
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';

-- Vérification (lecture seule).
select
  (select string_agg(p.proname, ' ' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('anon', p.oid, 'execute')) as fonctions_visiteur,
  (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and (has_table_privilege('anon', c.oid, 'select,insert,update,delete') or has_any_column_privilege('anon', c.oid, 'select'))) as tables_visiteur,
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('authenticated', p.oid, 'execute')) as fonctions_compte,
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and not has_function_privilege('service_role', p.oid, 'execute')) as fermees_au_serveur;
