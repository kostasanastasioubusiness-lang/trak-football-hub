import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { toPlayerEvent, upcomingEventsFilter, type PlayerEvent } from '@/lib/player-events'

/** The player's events from today on, soonest first, through child_events (TRAK-164): the player frame's Home (today's
 *  line, the next match) and Events' Coming up share this one read. */
export function useUpcomingEvents(childId: string) {
  return useQuery({
    queryKey: ['player-home', 'upcoming', childId],
    enabled: !!childId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('child_events', { p_child: childId }).or(upcomingEventsFilter())
        .order('event_date', { ascending: true, nullsFirst: false }).order('starts_at', { ascending: true }).limit(20)
      if (error) throw error
      return (data ?? []).map(row => toPlayerEvent(row as Record<string, unknown>)).filter((e): e is PlayerEvent => e !== null)
    },
  })
}
