/**
 * Performs both verses with the browser's built-in text-to-speech over the
 * beat, highlighting each line as it's spoken, and tells the page when the
 * crowd should react. Every viewer's browser plays it locally, so there's no
 * audio to generate, store or pay for.
 */
import { useEffect, useRef, useState } from 'react'
import { Button, cn } from '@/components/ui'
import type { Side } from '@/lib/battle'
import { rhymeKey } from '@/lib/rhyme'
import { useBeat } from './audio'

export type Reaction = 'rhyme' | 'verseEnd'

const toLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

const endKey = (line: string) => {
  const m = line.match(/([A-Za-z'’-]+)[^A-Za-z'’-]*$/)
  return m ? rhymeKey(m[1]) : ''
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Chrome only lets speech start after the user has interacted with the page. */
const canAutoplay = () => {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  return ua ? ua.hasBeenActive : true
}

export function Performance({
  a,
  b,
  nameA,
  nameB,
  onPlaying,
  onReact,
  onDone,
}: {
  a: string
  b: string
  nameA: string
  nameB: string
  onPlaying: (playing: boolean) => void
  onReact: (r: Reaction) => void
  onDone: () => void
}) {
  const beat = useBeat()
  const [current, setCurrent] = useState<{ side: Side; line: number } | null>(null)
  const [started, setStarted] = useState(false)
  const run = useRef(0)
  const linesA = toLines(a)
  const linesB = toLines(b)

  useEffect(() => {
    if (canAutoplay()) void play()
    return () => {
      run.current++
      window.speechSynthesis?.cancel()
    }
  }, []) // eslint-disable-line

  function voices(): [SpeechSynthesisVoice | null, SpeechSynthesisVoice | null] {
    const en = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'))
    return [en[0] ?? null, en[1] ?? en[0] ?? null]
  }

  function speak(id: number, side: Side, lines: string[], voice: SpeechSynthesisVoice | null, pitch: number) {
    return new Promise<void>((resolve) => {
      let i = 0
      const next = () => {
        if (run.current !== id || i >= lines.length) return resolve()
        setCurrent({ side, line: i })
        const u = new SpeechSynthesisUtterance(lines[i])
        u.voice = voice
        u.rate = 1.05
        u.pitch = pitch
        const advance = () => {
          // A line that rhymes with the one before it gets a crowd reaction.
          if (run.current === id && i > 0 && endKey(lines[i]) && endKey(lines[i]) === endKey(lines[i - 1])) onReact('rhyme')
          i++
          next()
        }
        u.onend = advance
        u.onerror = advance
        window.speechSynthesis.speak(u)
      }
      next()
    })
  }

  async function play() {
    const id = ++run.current
    setStarted(true)
    if (!('speechSynthesis' in window)) return finish(id)
    window.speechSynthesis.cancel()
    onPlaying(true)
    beat.start()
    await wait(1400) // let the beat run for a bar first
    const [va, vb] = voices()
    await speak(id, 'A', linesA, va, 0.85)
    if (run.current !== id) return
    setCurrent(null)
    onReact('verseEnd')
    await wait(1800)
    await speak(id, 'B', linesB, vb, 1.15)
    if (run.current !== id) return
    setCurrent(null)
    onReact('verseEnd')
    await wait(800)
    finish(id)
  }

  function finish(id: number) {
    if (run.current !== id) return
    beat.stop()
    onPlaying(false)
    setCurrent(null)
    onDone()
  }

  function skip() {
    const id = ++run.current
    window.speechSynthesis?.cancel()
    finish(id)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Verse name={nameA} lines={linesA} active={current?.side === 'A' ? current.line : -1} dim={current?.side === 'B'} />
        <Verse name={nameB} lines={linesB} active={current?.side === 'B' ? current.line : -1} dim={current?.side === 'A'} />
      </div>
      <div className="flex items-center gap-4">
        {!started && (
          <Button size="lg" onClick={() => void play()}>
            Play
          </Button>
        )}
        <button type="button" onClick={skip} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          {started ? 'Skip' : 'Skip to scores'}
        </button>
      </div>
    </div>
  )
}

function Verse({ name, lines, active, dim }: { name: string; lines: string[]; active: number; dim: boolean }) {
  return (
    <div className={cn('rounded-lg border border-border p-4 transition-opacity duration-500', dim && 'opacity-40')}>
      <div className="mb-3 font-semibold">{name}</div>
      <div className="flex flex-col gap-1 text-[17px] leading-relaxed">
        {lines.map((l, i) => (
          <p
            key={i}
            className={cn(
              'origin-left transition-all duration-300',
              active === -1 ? 'text-foreground' : i === active ? 'scale-[1.03] text-foreground' : 'text-muted-foreground',
            )}
          >
            {l}
          </p>
        ))}
      </div>
    </div>
  )
}
