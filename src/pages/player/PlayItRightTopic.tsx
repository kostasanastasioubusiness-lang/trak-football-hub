import { useEffect, useRef } from 'react'
import { Navigate, useLocation, useMatch, useNavigate, useParams } from 'react-router-dom'
import { Check, TriangleAlert } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { Arriving } from '@/components/trak/Outline'
import { useFrameTrail } from '@/components/trak/FamilyFrame'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { LessonOutline, TopicOutline, TOPIC_ART, TOPIC_CARD } from '@/components/player/PlayerOutlines'
import { Lesson } from '@/components/player/play-it-right/Lesson'
import { LessonBody, LessonScreen, LessonTop } from '@/components/player/play-it-right/LessonScreen'
import { PixelArt } from '@/components/player/play-it-right/PixelArt'
import { WhoToCall } from '@/components/player/play-it-right/WhoToCall'
import { NEVER_SAVED, ROUND_TITLE } from '@/components/player/play-it-right/round'
import { useHelpContacts, type HelpContacts } from '@/lib/help-contacts'
import { historyIndex } from '@/lib/history-index'
import { finished, maySee, topicById, whyOnly, type Topic } from '@/lib/library/curriculum'
import { LESSON, PLAY_IT_RIGHT, lessonPath, topicPath, useCurriculum, usePlayed, useTopicPlayer } from '@/lib/play-it-right-player'
import { useTranslation } from '@/lib/i18n'

/* TRAK-998 (Play It Right, new content 3/12, index TRAK-995; look: play-it-right-rounds.html there): one topic, from
   its page to the end. The rounds come one at a time under a bar of how far they are; the end says the idea again. A
   finished round is saved by its id, once; no answer and no time. A safety topic says who to call on each of its screens
   (TRAK-1001). Private to the player. Nothing links here until TRAK-1002. TRAK-1013: the pixel player, the ball rolling to
   the goal, the cheer. TRAK-1016: the rounds and the end are the lesson, over the whole screen, at an address of its own
   under this one's. TRAK-1017 (new look 6/15): the topic's own page, in the Development frame, with its way back to Play
   It Right; a topic the player may not see (maySee) opens Play It Right instead. */

/** Play again opens the lesson at its first round (Lesson's `again`). */
const AGAIN = { again: true }

/** A topic's page: its card (the art, its area and whether it's done, its name, the idea, why it matters, Play), what
 *  good looks like, and what to be careful of, as a warning on a safety topic, which also says who to call. Done: every
 *  round but the practice played (finished); its button reads Play again. `playing`: its lesson is open over it, so the
 *  pixel player rests. */
function TopicPage({ topic, done, contacts, playing }: { topic: Topic; done: boolean; contacts: HelpContacts; playing: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const why = whyOnly(topic)
  return <div className="arc grid grid-cols-[minmax(0,1fr)] gap-6 pb-4 laptop:gap-8">
    <section aria-labelledby="topic-title" className={TOPIC_CARD}>
      {playing ? <div className={TOPIC_ART} /> : <PixelArt move={topic.id} label={t('playItRight:artOf', { name: topic.name })} className={TOPIC_ART} />}
      <div className="grid content-center gap-3.5 p-5 laptop:p-6">
        <div className="grid gap-2">
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-caption text-ink-3">
            {t(`playItRight:areas.${topic.area}`)}
            {done && <span className="inline-flex items-center gap-1 font-semibold text-ink">
              <Check size={14} aria-hidden="true" className="text-success" />{t('playItRight:finished')}
            </span>}
          </p>
          <h2 id="topic-title" className={ROUND_TITLE}>{topic.name}</h2>
        </div>
        <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
        {why && <p className="m-0 text-body leading-snug text-ink-2">{why}</p>}
        <Button className="w-full laptop:w-auto laptop:min-w-40 laptop:justify-self-start"
          onClick={() => navigate(lessonPath(topic.id), done ? { state: AGAIN } : undefined)}>
          {t(done ? 'playItRight:playAgain' : 'playItRight:playTopic')}
        </Button>
      </div>
    </section>
    {topic.good.length > 0 && <section aria-labelledby="topic-good" className="grid gap-3">
      <SectionLabel id="topic-good">{t('playItRight:goodLooksLike')}</SectionLabel>
      <ul className={`${CARD} m-0 grid list-none gap-3`}>
        {topic.good.map(point => <li key={point} className="flex gap-3 text-body leading-snug text-ink">
          <Check size={18} aria-hidden="true" className="mt-0.5 flex-none text-success" />{point.charAt(0).toUpperCase() + point.slice(1)}
        </li>)}
      </ul>
    </section>}
    {topic.care && (topic.alwaysOpen ? <Alert tone="warning" title={topic.care} />
      : <p className="m-0 flex gap-3 rounded-xl bg-raised px-4 py-3.5 text-body leading-snug text-ink">
        <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 flex-none" />{topic.care}
      </p>)}
    {topic.alwaysOpen && <WhoToCall contacts={contacts} askForHelp={topic.id === NEVER_SAVED} />}
  </div>
}

/** Out of the lesson, to where the player came from; to the topic's page when the lesson was the first thing opened. */
function useLeave(topicId = '') {
  const navigate = useNavigate()
  const { key } = useLocation()
  // Going back takes a moment: a second press in it would go back twice.
  const left = useRef(false)
  useEffect(() => { left.current = false }, [key])
  return () => {
    if (left.current) return
    left.current = true
    if (historyIndex()) navigate(-1)
    else navigate(topicPath(topicId), { replace: true })
  }
}

export default function PlayItRightTopic() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { topicId } = useParams()
  const { state } = useLocation()
  const playing = !!useMatch(LESSON)
  const leave = useLeave(topicId)
  const contacts = useHelpContacts(user?.id)
  const curriculum = useCurriculum()
  const player = useTopicPlayer(user?.id)
  // Nothing of Ask for help is ever saved, not even that it was opened, and what was played is never asked for.
  const saves = topicId !== NEVER_SAVED
  const { played, markPlayed, ready } = usePlayed(saves ? user?.id : undefined)
  const topic = curriculum.data && topicById(curriculum.data, topicId)
  const tab = t('playItRight:tab')
  useFrameTrail(topic?.name ?? tab, PLAY_IT_RIGHT, { to: PLAY_IT_RIGHT, label: tab })
  if (!user) return null
  if (topic && player && !maySee(topic, player)) return <Navigate to={PLAY_IT_RIGHT} replace />
  // Shown once known: the topic, who the player is, and what they've played (to say Done and where the lesson opens).
  const shown = topic && player && (ready || !saves) ? topic : null

  const missing = curriculum.isError ? <LoadError what={t('playItRight:topic')} onRetry={() => void curriculum.refetch()} retrying={curriculum.isFetching} />
    : curriculum.data && !topic ? <p className="m-0 text-body text-ink-2">{t('playItRight:notFound')}</p> : null

  return <>
    <MobileShell>
      <div className="arc laptop:pt-6">
        <Arriving outline={<TopicOutline />}>
          {missing ?? (shown ? <TopicPage topic={shown} done={finished(shown, played)} contacts={contacts} playing={playing} /> : <TopicOutline />)}
        </Arriving>
      </div>
    </MobileShell>
    <LessonScreen open={playing} title={topic?.name ?? tab} onLeave={leave}>
      {shown
        ? <Lesson key={shown.id} topic={shown} tacticalNote={curriculum.data!.tacticalNote} contacts={contacts} played={played} markPlayed={markPlayed}
          onLeave={leave} again={(state as typeof AGAIN | null)?.again === true} />
        : <>
          <LessonTop name={topic?.name} onLeave={leave} />
          {missing ? <LessonBody>{missing}</LessonBody> : <LessonOutline />}
        </>}
    </LessonScreen>
  </>
}
