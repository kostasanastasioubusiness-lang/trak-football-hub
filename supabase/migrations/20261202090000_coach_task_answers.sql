-- TRAK-670 (coach–player; rule 0.1 in Makis's workflows page, O2 answered by Kostas on 25 Nov): the coach sees who
-- answered. One row per task the caller sent: from "+" (create_task), an announcement's Got it and a training plan's
-- Got it. Each row carries the players who answered, newest first, with when. No count, no "n of m" and no list of
-- players who haven't answered: the PR list removed task_progress and its counts on 23 Nov, so nothing here counts.
--
-- Who reads: only the squad's coach, for squads they still coach, in their own academy, with the tasks switch on.
-- Anyone else (another coach, a player, a parent) gets no rows. Like TRAK-578, there is still no grant or policy on
-- trak_tasks or task_responses; this function is the only way in, and every check is inside it.
--
-- Left out of the names: an answer the player undid (its row is gone), a Got it made out of date by a change (the
-- same rule as my_tasks), and a player whose consent is missing or withdrawn. Event "seen" receipts (flow W3) are not
-- tasks a coach asked for and are left out (Imad decides whether they come later).
--
-- Rollback: a follow-up migration with DROP FUNCTION public.coach_task_answers().

CREATE FUNCTION public.coach_task_answers()
RETURNS TABLE (
  task_id uuid, squad text, source_type text, source_id uuid, squad_player_id uuid, player_name text,
  answer_kind text, title text, due_at timestamptz, time_zone text, closed boolean, created_at timestamptz,
  answers jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.squad, t.source_type, t.source_id, t.squad_player_id, own.player_name,
    t.answer_kind, t.title, t.due_at, trak_private.academy_time_zone(t.organization_id), t.status = 'closed', t.created_at,
    coalesce((
      SELECT jsonb_agg(jsonb_build_object('name', sp.player_name, 'answered_at', a.responded_at)
        ORDER BY a.responded_at DESC, sp.player_name)
      FROM public.task_responses a
      JOIN public.squad_players sp ON sp.id = a.squad_player_id
      WHERE a.task_id = t.id
        AND NOT (t.answer_kind = 'got_it' AND a.source_version < t.source_version)
        AND NOT trak_private.squad_player_consent_required(sp.id)
    ), '[]'::jsonb)
  FROM public.trak_tasks t
  LEFT JOIN public.squad_players own ON own.id = t.squad_player_id
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND public.is_coach()
    AND t.coach_user_id = (SELECT auth.uid())
    AND t.organization_id = public.my_coach_organization_id()
    AND t.answer_kind <> 'seen'
    AND trak_private.coaches_squad(t.squad)
    AND public.feature_on('tasks')
  ORDER BY t.created_at DESC, t.id;
$$;

REVOKE ALL ON FUNCTION public.coach_task_answers() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.coach_task_answers() TO authenticated;
COMMENT ON FUNCTION public.coach_task_answers() IS
  'TRAK-670: the caller''s own tasks (from +, announcements, training plans) with the players who answered, newest first. Coaches only, for squads they coach, with the tasks switch on. No counts.';
