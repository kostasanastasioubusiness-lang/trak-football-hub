-- TRAK-708 step 2 (Player frame 14/14, index TRAK-690). The player frame goes on for every academy, after Stop B
-- (Imad's live look on Trak Test Academy). Until now 'player_frame' was on for Trak Test Academy only (20261202190000).
-- Step 1 (#918) already sends every old player link to its place in the frame.
--
-- The trigger that gives a new academy its switches (last redefined in 20261206085000, which added awards) now gives
-- it player_frame too, and every existing academy is switched on once here. 'player_look' stays out: TRAK-738 turns it on after this.
--
--   way back for one academy:  DELETE FROM public.academy_features WHERE organization_id = '<academy id>' AND feature = 'player_frame';

CREATE OR REPLACE FUNCTION public.new_academy_starts_with_events_on()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.academy_features(organization_id, feature)
  SELECT NEW.id, f FROM unnest(ARRAY['events', 'games', 'training', 'family_look', 'season_plan', 'tasks', 'announcements', 'squad_grid',
                                     'awards', 'player_frame']) f
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;

INSERT INTO public.academy_features(organization_id, feature)
SELECT o.id, 'player_frame' FROM public.organizations o
ON CONFLICT DO NOTHING;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.organizations o
    WHERE NOT EXISTS (SELECT 1 FROM public.academy_features a WHERE a.organization_id = o.id AND a.feature = 'player_frame')) THEN
    RAISE EXCEPTION 'An academy is still without player_frame after the switch-on';
  END IF;
END $$;
