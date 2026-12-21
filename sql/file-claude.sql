-- =====================================================================================
-- file-claude.sql : ACCÈS LIMITÉ DE LA TÂCHE « FILE D'ATTENTE CLAUDE » À L'API DU NAS
-- =====================================================================================
-- La tâche horaire (cloud) appelle https://vocab-api.nuagepean.fr/rest/v1/rpc/… avec un jeton au rôle « claude_file ».
-- Ce rôle ne peut appeler QUE les fonctions de la file (claude_last_run_mark, claude_queue_take/batch/add_result/finish,
-- claude_report_batch/answer) et la recherche du dictionnaire (claude_dict_lookup, lecture seule). Aucun droit sur les
-- tables. La clé SERVICE_ROLE_KEY ne sort donc jamais du serveur (règle du contrat dashboard).
-- Le jeton est fabriqué par scripts/cle-file-claude.sh.
-- Relançable. Ne remplace aucune fonction, table ou règle existante : 1 rôle et 1 fonction NOUVEAUX, et les fonctions de
-- la file refermées aux visiteurs et aux comptes.
--
-- COUPER L'ACCÈS (le jeton ne vaut plus rien tout de suite) :  revoke claude_file from authenticator;
-- TOUT RETIRER :
--   drop function if exists public.claude_dict_lookup(text, text);
--   revoke claude_file from authenticator; drop owned by claude_file; drop role claude_file;
-- =====================================================================================
begin;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'claude_file') then
    create role claude_file nologin noinherit nobypassrls;
  end if;
end $$;
grant claude_file to authenticator;
grant usage on schema public to claude_file;

-- Dictionnaire commun, lecture seule : tous les sens (non fusionnés) qui ont un des mots (séparés par « / »).
create or replace function public.claude_dict_lookup(p_lang text, p_words text)
returns table (sense_id uuid, lang text, word text, pos text, ex text, ex_tr jsonb)
language sql stable security definer set search_path to '' as $function$
  select v.sense_id, v.lang::text, v.word::text, v.pos::text, v.ex::text, to_jsonb(v.ex_tr)
    from public.dict_values v
    join public.dict_senses s on s.id = v.sense_id and s.merged_into is null
   where v.sense_id in (
           select v2.sense_id from public.dict_values v2
             join public.dict_senses s2 on s2.id = v2.sense_id and s2.merged_into is null
            where v2.lang = p_lang and v2.norms && public.dict_norms(left(p_words, 4000)))
   order by v.sense_id, v.lang
   limit 300;
$function$;
revoke all on function public.claude_dict_lookup(text, text) from public, anon, authenticated;
grant execute on function public.claude_dict_lookup(text, text) to claude_file, service_role;

grant execute on function
  public.claude_last_run_mark(),
  public.claude_queue_take(integer),
  public.claude_queue_batch(uuid, integer),
  public.claude_queue_add_result(uuid, integer, jsonb),
  public.claude_queue_finish(uuid, text, text),
  public.claude_report_batch(uuid),
  public.claude_report_answer(uuid, jsonb),
  public.app_version_gate()              -- contrôle de version de PostgREST, exécuté avec le rôle de l'appelant
  to claude_file;

-- Les fonctions de la file ne sont pas pour les comptes ni pour les visiteurs (étapes 18, 66, 85). Le déménagement vers le
-- NAS avait perdu ces refus (droits par défaut de Supabase redonnés à anon et authenticated) : on les remet.
revoke all on function
  public.claude_last_run_mark(),
  public.claude_queue_take(integer),
  public.claude_queue_batch(uuid, integer),
  public.claude_queue_add_result(uuid, integer, jsonb),
  public.claude_queue_finish(uuid, text, text),
  public.claude_report_batch(uuid),
  public.claude_report_answer(uuid, jsonb)
  from public, anon, authenticated;

commit;
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- Vérification (lecture seule) : tout doit être « oui ».
select
  case when pg_has_role('authenticator', 'claude_file', 'member') then 'oui' else 'NON' end as role_branche,
  case when has_function_privilege('claude_file', 'public.claude_queue_take(integer)', 'execute')
        and has_function_privilege('claude_file', 'public.claude_dict_lookup(text, text)', 'execute')
       then 'oui' else 'NON' end as fonctions,
  case when not has_function_privilege('anon', 'public.claude_queue_take(integer)', 'execute')
        and not has_function_privilege('authenticated', 'public.claude_queue_take(integer)', 'execute')
        and not has_function_privilege('anon', 'public.claude_dict_lookup(text, text)', 'execute')
        and not has_function_privilege('authenticated', 'public.claude_dict_lookup(text, text)', 'execute')
       then 'oui' else 'NON' end as ferme_aux_comptes,
  case when not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace
                           and c.relkind in ('r', 'v', 'm', 'p')
                           and has_table_privilege('claude_file', c.oid, 'select,insert,update,delete'))
       then 'oui' else 'NON' end as aucune_table;
