-- @trak-suite mode=--coach-task-answers in-all=true
-- TRAK-670: the coach sees who answered each task they sent (from "+", an announcement's Got it, a training plan's
-- Got it), by name, newest first, with no count. Another coach, a coach in another academy, a player, a parent and
-- anon read nothing. An undone answer, an outdated Got it and a player without consent leave the list; with the tasks
-- switch off the coach reads nothing. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing task fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.t670id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('96700000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE t670_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON t670_results TO authenticated, anon;
CREATE TEMP TABLE t670_kept(name text PRIMARY KEY, id uuid);
GRANT SELECT, INSERT ON t670_kept TO authenticated, anon;
CREATE FUNCTION pg_temp.t670actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.t670id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.t670check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.t670_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.t670refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.t670task(name text) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT id FROM pg_temp.t670_kept WHERE t670_kept.name = $1
$$;
-- Who answered a kept task, as the caller reads it: "Name, Name" newest first, "-" for nobody, "none" for no row.
CREATE FUNCTION pg_temp.t670who(name text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT coalesce(nullif((SELECT string_agg(replace(e->>'name', 'Synthetic Player ', ''), ', ' ORDER BY o)
     FROM jsonb_array_elements(c.answers) WITH ORDINALITY x(e, o)), ''), '-')
   FROM public.coach_task_answers() c WHERE c.task_id = pg_temp.t670task(name)), 'none')
$$;
CREATE FUNCTION pg_temp.t670rows() RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT count(*) FROM public.coach_task_answers()
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Academy A (100): Coach One (10) has U16: Ola (40, adult, 20), Kai (42, 14, parent 30, consent) and Leo (46, 14, no
-- consent, 26). Coach Two (11), also in A, has a U16 of his own with Zed (48, adult, 28). Academy B (101): Coach Three
-- (12) has a U16 with Max (44, adult, 24). Tasks and announcements are on in both academies.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.t670id(n),'synthetic-'||n||'@task670.invalid',now() FROM unnest(ARRAY[1,2,10,11,12,20,22,24,26,28,30]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.t670id(1),'club','Synthetic Admin A'),(pg_temp.t670id(2),'club','Synthetic Admin B'),
 (pg_temp.t670id(10),'coach','Synthetic Coach One'),(pg_temp.t670id(11),'coach','Synthetic Coach Two'),
 (pg_temp.t670id(12),'coach','Synthetic Coach Three'),
 (pg_temp.t670id(20),'player','Synthetic Player Ola'),(pg_temp.t670id(22),'player','Synthetic Player Kai'),
 (pg_temp.t670id(24),'player','Synthetic Player Max'),(pg_temp.t670id(26),'player','Synthetic Player Leo'),
 (pg_temp.t670id(28),'player','Synthetic Player Zed'),
 (pg_temp.t670id(30),'parent','Synthetic Parent Kai');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.t670id(100),pg_temp.t670id(1),'Answers Academy A','T670A1'),(pg_temp.t670id(101),pg_temp.t670id(2),'Answers Academy B','T670B1');
INSERT INTO public.coach_details(user_id,organization_id) VALUES
 (pg_temp.t670id(10),pg_temp.t670id(100)),(pg_temp.t670id(11),pg_temp.t670id(100)),(pg_temp.t670id(12),pg_temp.t670id(101));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.t670id(20), current_date - interval '20 years'),(pg_temp.t670id(22), current_date - interval '14 years'),
 (pg_temp.t670id(24), current_date - interval '20 years'),(pg_temp.t670id(26), current_date - interval '14 years'),
 (pg_temp.t670id(28), current_date - interval '20 years');
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES (pg_temp.t670id(22),pg_temp.t670id(30));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id) VALUES
 (pg_temp.t670id(40),pg_temp.t670id(10),'Synthetic Player Ola','U16',pg_temp.t670id(20)),
 (pg_temp.t670id(42),pg_temp.t670id(10),'Synthetic Player Kai','U16',pg_temp.t670id(22)),
 (pg_temp.t670id(46),pg_temp.t670id(10),'Synthetic Player Leo','U16',pg_temp.t670id(26)),
 (pg_temp.t670id(48),pg_temp.t670id(11),'Synthetic Player Zed','U16',pg_temp.t670id(28)),
 (pg_temp.t670id(44),pg_temp.t670id(12),'Synthetic Player Max','U16',pg_temp.t670id(24));
DELETE FROM public.academy_features WHERE organization_id IN (pg_temp.t670id(100),pg_temp.t670id(101));
INSERT INTO public.academy_features(organization_id,feature)
 SELECT o, f FROM unnest(ARRAY[pg_temp.t670id(100),pg_temp.t670id(101)]) o, unnest(ARRAY['tasks','announcements']) f;
SET LOCAL ROLE authenticated;
SELECT pg_temp.t670actor(30);
SELECT public.record_parental_consent(pg_temp.t670id(22), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 1. Coach One asks; players answer ──────────────────────────────────────
SELECT pg_temp.t670actor(10);
INSERT INTO pg_temp.t670_kept SELECT 'squad-done', public.create_task('U16', NULL, 'done', 'Watch the clip', current_date + 3);
INSERT INTO pg_temp.t670_kept SELECT 'ola-review', public.create_task('U16', pg_temp.t670id(40), 'ready_for_review', 'Film your passing', current_date + 4);
INSERT INTO pg_temp.t670_kept SELECT 'bus', publish_announcement FROM public.publish_announcement('U16', 'Bring your passport', NULL, current_date + 2);
SELECT pg_temp.t670actor(11);
INSERT INTO pg_temp.t670_kept SELECT 'two-squad', public.create_task('U16', NULL, 'got_it', 'Coach Two''s task', current_date + 2);
RESET ROLE;
-- The announcement's Got it is its task; a training plan's Got it and an event's "seen" are made by their own saves.
UPDATE pg_temp.t670_kept SET name = 'bus-announcement' WHERE name = 'bus';
INSERT INTO pg_temp.t670_kept SELECT 'bus', id FROM public.trak_tasks WHERE source_type = 'announcement' AND source_id = pg_temp.t670task('bus-announcement');
INSERT INTO public.trak_tasks (id, organization_id, coach_user_id, squad, source_type, source_id, answer_kind, title, due_at)
VALUES (pg_temp.t670id(60), pg_temp.t670id(100), pg_temp.t670id(10), 'U16', 'training_plan', pg_temp.t670id(70), 'got_it', 'Training plan: Finishing', now() + interval '2 days'),
       (pg_temp.t670id(61), pg_temp.t670id(100), pg_temp.t670id(10), 'U16', 'event', pg_temp.t670id(71), 'seen', 'Event moved', now() + interval '2 days');
INSERT INTO pg_temp.t670_kept VALUES ('plan', pg_temp.t670id(60)), ('seen', pg_temp.t670id(61));
SET LOCAL ROLE authenticated;
SELECT pg_temp.t670actor(20);
SELECT public.respond_to_task(pg_temp.t670task(n)) FROM unnest(ARRAY['squad-done','ola-review','bus','plan','seen']) n;
SELECT pg_temp.t670actor(22);
SELECT public.respond_to_task(pg_temp.t670task(n)) FROM unnest(ARRAY['squad-done','bus','plan']) n;
SELECT pg_temp.t670actor(28);
SELECT public.respond_to_task(pg_temp.t670task('two-squad'));
RESET ROLE;
-- Ola answered two days ago, Kai yesterday, so Kai comes first.
UPDATE public.task_responses SET responded_at = now() - interval '2 days' WHERE squad_player_id = pg_temp.t670id(40);
UPDATE public.task_responses SET responded_at = now() - interval '1 day' WHERE squad_player_id = pg_temp.t670id(42);
SELECT pg_temp.t670check((SELECT count(*) FROM public.task_responses) = 9, '1 CONTROL the nine answers above were stored',
  (SELECT count(*) FROM public.task_responses)::text);
SET LOCAL ROLE authenticated;

-- ── 2. The squad's coach reads who answered, by name ───────────────────────
SELECT pg_temp.t670actor(10);
SELECT pg_temp.t670check(pg_temp.t670rows() = 4 AND pg_temp.t670who('seen') = 'none' AND pg_temp.t670who('two-squad') = 'none',
  '2 Coach One reads his four tasks: from +, the announcement and the plan; no "seen" receipt, not Coach Two''s', pg_temp.t670rows()::text);
SELECT pg_temp.t670check(pg_temp.t670who('squad-done') = 'Kai, Ola' AND pg_temp.t670who('bus') = 'Kai, Ola'
    AND pg_temp.t670who('plan') = 'Kai, Ola' AND pg_temp.t670who('ola-review') = 'Ola',
  '2 each task names who answered, newest first',
  pg_temp.t670who('squad-done') || ' / ' || pg_temp.t670who('bus') || ' / ' || pg_temp.t670who('plan') || ' / ' || pg_temp.t670who('ola-review'));
SELECT pg_temp.t670check((SELECT c.source_type = 'manual' AND c.squad = 'U16' AND c.squad_player_id = pg_temp.t670id(40)
    AND c.player_name = 'Synthetic Player Ola' AND c.answer_kind = 'ready_for_review' AND c.title = 'Film your passing'
    AND c.time_zone = 'Asia/Dubai' AND NOT c.closed
    FROM public.coach_task_answers() c WHERE c.task_id = pg_temp.t670task('ola-review'))
    AND (SELECT c.source_type = 'announcement' AND c.source_id = pg_temp.t670task('bus-announcement') AND c.squad_player_id IS NULL
      FROM public.coach_task_answers() c WHERE c.task_id = pg_temp.t670task('bus')),
  '2 a row says what it was, to whom, the answer asked for, and the academy''s time zone');
SELECT pg_temp.t670check((SELECT (c.answers->0->>'answered_at')::timestamptz BETWEEN now() - interval '25 hours' AND now() - interval '23 hours'
    FROM public.coach_task_answers() c WHERE c.task_id = pg_temp.t670task('squad-done')),
  '2 each name comes with when it answered');
RESET ROLE;
CREATE TEMP TABLE t670_order AS
 SELECT array_agg(t.id ORDER BY t.created_at DESC, t.id) AS ids FROM public.trak_tasks t
 WHERE t.coach_user_id = pg_temp.t670id(10) AND t.answer_kind <> 'seen';
GRANT SELECT ON t670_order TO authenticated;
SET LOCAL ROLE authenticated;
SELECT pg_temp.t670check((SELECT array_agg(c.task_id) FROM public.coach_task_answers() c) = (SELECT ids FROM pg_temp.t670_order),
  '2 newest task first');

-- ── 3. No count anywhere in the reply ──────────────────────────────────────
RESET ROLE;
SELECT pg_temp.t670check((SELECT array_agg(n ORDER BY o) FROM pg_proc p, unnest(p.proargnames) WITH ORDINALITY x(n, o)
    WHERE p.oid = 'public.coach_task_answers()'::regprocedure AND p.proargmodes[o] = 't')
    = ARRAY['task_id','squad','source_type','source_id','squad_player_id','player_name','answer_kind','title','due_at',
      'time_zone','closed','created_at','answers'],
  '3 the reply has no count column: exactly these thirteen');
SET LOCAL ROLE authenticated;
SELECT pg_temp.t670actor(10);
SELECT pg_temp.t670check(NOT EXISTS (SELECT 1 FROM public.coach_task_answers() c, jsonb_array_elements(c.answers) e
    WHERE (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(e) k) <> ARRAY['answered_at','name']),
  '3 each answer is only a name and when: no number, no missing players');

-- ── 4. Nobody else reads the names ─────────────────────────────────────────
SELECT pg_temp.t670actor(11);
SELECT pg_temp.t670check(pg_temp.t670rows() = 1 AND pg_temp.t670who('two-squad') = 'Zed' AND pg_temp.t670who('squad-done') = 'none',
  '4 Coach Two, in the same academy, reads only his own squad''s task');
SELECT pg_temp.t670actor(12);
SELECT pg_temp.t670check(pg_temp.t670rows() = 0, '4 a coach in another academy reads nothing');
SELECT pg_temp.t670actor(20);
SELECT pg_temp.t670check(pg_temp.t670rows() = 0, '4 a player reads nothing');
SELECT pg_temp.t670actor(30);
SELECT pg_temp.t670check(pg_temp.t670rows() = 0, '4 a parent reads nothing');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.t670check(pg_temp.t670refused('SELECT * FROM public.coach_task_answers()', '42501'), '4 anon can''t call it');
RESET ROLE;
SELECT pg_temp.t670check(NOT has_table_privilege('authenticated', 'public.task_responses', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.trak_tasks', 'SELECT'),
  '4 still no direct read of the tables');
SET LOCAL ROLE authenticated;

-- ── 5. An undone answer and an outdated Got it leave the list ─────────────
SELECT pg_temp.t670actor(22);
SELECT public.undo_task_response(pg_temp.t670task('squad-done'));
SELECT pg_temp.t670actor(10);
SELECT pg_temp.t670check(pg_temp.t670who('squad-done') = 'Ola', '5 Kai undid his Done, so only Ola is named', pg_temp.t670who('squad-done'));
RESET ROLE;
UPDATE public.trak_tasks SET source_version = 2 WHERE id IN (pg_temp.t670task('plan'), pg_temp.t670task('squad-done'));
SET LOCAL ROLE authenticated;
SELECT pg_temp.t670check(pg_temp.t670who('plan') = '-' AND pg_temp.t670who('squad-done') = 'Ola',
  '5 the plan changed: its Got its leave the list; a Done stays', pg_temp.t670who('plan') || ' / ' || pg_temp.t670who('squad-done'));
SELECT pg_temp.t670actor(20);
SELECT public.respond_to_task(pg_temp.t670task('plan'));
SELECT pg_temp.t670actor(10);
SELECT pg_temp.t670check(pg_temp.t670who('plan') = 'Ola', '5 Ola''s new Got it is named again');

-- ── 6. A player whose consent is withdrawn is left out ─────────────────────
SELECT pg_temp.t670actor(30);
SELECT public.withdraw_parental_consent(pg_temp.t670id(22));
SELECT pg_temp.t670actor(10);
SELECT pg_temp.t670check(pg_temp.t670who('bus') = 'Ola', '6 with consent withdrawn, Kai is left out', pg_temp.t670who('bus'));
RESET ROLE;
SELECT pg_temp.t670check(EXISTS (SELECT 1 FROM public.task_responses WHERE squad_player_id = pg_temp.t670id(42) AND task_id = pg_temp.t670task('bus')),
  '6 CONTROL Kai''s answer is still stored');
SET LOCAL ROLE authenticated;

-- ── 7. An ended task keeps its names ───────────────────────────────────────
SELECT pg_temp.t670actor(10);
SELECT public.withdraw_announcement(pg_temp.t670task('bus-announcement'));
SELECT pg_temp.t670check((SELECT c.closed FROM public.coach_task_answers() c WHERE c.task_id = pg_temp.t670task('bus'))
    AND pg_temp.t670who('bus') = 'Ola',
  '7 a withdrawn announcement shows as closed, still with who answered');

-- ── 8. The switch ───────────────────────────────────────────────────────────
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id = pg_temp.t670id(100) AND feature = 'tasks';
SET LOCAL ROLE authenticated;
SELECT pg_temp.t670actor(10);
SELECT pg_temp.t670check(pg_temp.t670rows() = 0, '8 with the tasks switch off, the coach reads nothing');

-- ── Result ──────────────────────────────────────────────────────────────────
RESET ROLE;
DO $$ DECLARE failed text; BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.t670_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Coach task answer checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.t670_results) < 20 THEN RAISE EXCEPTION 'Coach task answers: only % checks ran', (SELECT count(*) FROM pg_temp.t670_results); END IF;
END $$;
ROLLBACK;
