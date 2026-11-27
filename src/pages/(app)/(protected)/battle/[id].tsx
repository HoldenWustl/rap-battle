/**
 * One battle, live.
 *
 * What each person can see is decided on the server, not here: `battles` is
 * readable by everyone, but `verses` is readable only by its author, so this
 * page can show your own submitted verse and has no way to load your
 * opponent's until the submitVerse action copies both onto the battle.
 *
 * As soon as both verses are in, every open copy of this page starts the
 * performance on its own, then shows the judge's scores.
 */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth, useQuery, useUser } from 'deepspace'
import { Button, useToast } from '@/components/ui'
import { Crowd, type CrowdBurst } from '@/components/battle/Crowd'
import { Performance, type Reaction } from '@/components/battle/Performance'
import { Scoreboard } from '@/components/battle/Scoreboard'
import { VerseEditor } from '@/components/battle/VerseEditor'
import { applause } from '@/components/battle/audio'
import { callAction } from '@/lib/actions'
import { currentRound, parseRounds, parseVerdict, type BattleData, type VerseData } from '@/lib/battle'

export default function BattlePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { userId } = useAuth()
  const { user } = useUser()
  const { error: toastError, success: toastSuccess } = useToast()

  const battles = useQuery<BattleData>('battles', { orderBy: 'createdAt', orderDir: 'desc', limit: 200 })
  const myVerses = useQuery<VerseData>('verses', { where: { battleId: id } })

  const [busy, setBusy] = useState(false)
  const [performed, setPerformed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [burst, setBurst] = useState<CrowdBurst>({ n: 0, size: 'small' })
  const [replay, setReplay] = useState(0)

  const rec = battles.records.find((r) => r.recordId === id)

  if (!rec) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-muted-foreground">
        {battles.status === 'loading' ? 'Loading…' : "This battle doesn't exist."}
        {battles.status !== 'loading' && (
          <Button variant="outline" onClick={() => navigate('/home')}>
            Back
          </Button>
        )}
      </div>
    )
  }

  const b = rec.data
  const side = b.playerA === userId ? 'A' : b.playerB === userId ? 'B' : null
  const round = String(currentRound(b))
  const submitted = side === 'A' ? b.lockedA === round : side === 'B' ? b.lockedB === round : false
  const opponentSubmitted = side === 'A' ? b.lockedB === round : b.lockedA === round
  const opponentName = side === 'A' ? b.nameB : b.nameA
  const myVerse = myVerses.records.find((v) => v.data.round === round)
  const revealed = parseRounds(b.roundsJson)[0]
  const verdict = parseVerdict(b.judgeJson)
  const scored = Boolean(verdict?.a && verdict.b && !verdict.error)

  async function act(name: string, params: Record<string, unknown>) {
    setBusy(true)
    try {
      await callAction(name, params)
      return true
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  function react(r: Reaction | 'winner') {
    const size = r === 'rhyme' ? 'small' : 'big'
    setBurst((x) => ({ n: x.n + 1, size }))
    if (r === 'verseEnd') applause(0.8, 2.4)
    if (r === 'winner') applause(1.3, 3.5)
  }

  function copyLink() {
    void navigator.clipboard?.writeText(window.location.href)
    toastSuccess('Link copied')
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{b.topic}</h1>
        <p className="text-muted-foreground">{b.nameB ? `${b.nameA} vs ${b.nameB}` : b.nameA}</p>
      </header>

      {b.status === 'waiting' &&
        (side === 'A' ? (
          <div className="flex flex-col items-start gap-3">
            <p>
              Waiting for someone to join. Send them the code <span className="font-mono font-semibold">{b.code}</span>{' '}
              or the link.
            </p>
            <Button variant="outline" size="sm" onClick={copyLink}>
              Copy link
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p>{b.nameA} is waiting for an opponent.</p>
            <Button disabled={busy} onClick={() => act('joinBattle', { battleId: id, displayName: user?.name ?? '' })}>
              Join
            </Button>
          </div>
        ))}

      {b.status === 'writing' && side && !submitted && (
        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground">
            {opponentSubmitted ? `${opponentName} already submitted.` : `${opponentName} is writing too.`} Four lines
            max. Neither of you sees the other&apos;s verse until you both submit.
          </p>
          <VerseEditor battleId={id} busy={busy} onSubmit={(text) => void act('submitVerse', { battleId: id, text })} />
        </div>
      )}

      {b.status === 'writing' && side && submitted && (
        <div className="flex flex-col gap-3">
          <p>Submitted. It plays as soon as {opponentName} is done.</p>
          {myVerse && (
            <p className="whitespace-pre-wrap rounded-lg border border-border p-4 text-muted-foreground">{myVerse.data.text}</p>
          )}
        </div>
      )}

      {b.status === 'writing' && !side && (
        <p className="text-muted-foreground">Both of them are writing. It&apos;ll play here when they&apos;re done.</p>
      )}

      {revealed && (
        <div className="flex flex-col gap-6">
          {!performed && (
            <Performance
              key={replay}
              a={revealed.a}
              b={revealed.b}
              nameA={b.nameA}
              nameB={b.nameB}
              onPlaying={setPlaying}
              onReact={react}
              onDone={() => setPerformed(true)}
            />
          )}

          {performed && b.status === 'judging' && (
            <p className="flex items-center gap-3 text-muted-foreground">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
              The judge is deciding…
            </p>
          )}

          {performed && b.status === 'final' && scored && verdict && (
            <Scoreboard verdict={verdict} nameA={b.nameA} nameB={b.nameB} onWinner={() => react('winner')} />
          )}

          {performed && b.status === 'final' && !scored && (
            <div className="flex flex-col items-start gap-3">
              <p className="text-muted-foreground">The judge couldn&apos;t score this one. {verdict?.error ?? ''}</p>
              {side && (
                <Button variant="outline" disabled={busy} onClick={() => act('rejudge', { battleId: id })}>
                  Try again
                </Button>
              )}
            </div>
          )}

          <Crowd hyped={playing} burst={burst} />

          {performed && (
            <Button
              variant="ghost"
              className="self-start"
              onClick={() => {
                setReplay((r) => r + 1)
                setPerformed(false)
              }}
            >
              Play again
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
