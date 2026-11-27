/**
 * The audience: a row of silhouettes that nod to the beat while a verse is
 * playing, and reactions that float up when something lands.
 */
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/components/ui'
import { BEAT_SECONDS } from './audio'

export type CrowdBurst = { n: number; size: 'small' | 'big' }

const PEOPLE = 18
const REACTIONS = ['🔥', '👏', '🙌', '😮', '💯', '😂']

export function Crowd({ hyped, burst }: { hyped: boolean; burst: CrowdBurst }) {
  const [floaters, setFloaters] = useState<Array<{ id: number; emoji: string; left: number; delay: number }>>([])
  const nextId = useRef(0)
  const timers = useRef<number[]>([])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  useEffect(() => {
    if (burst.n === 0) return
    const count = burst.size === 'big' ? 14 : 4
    const fresh = Array.from({ length: count }, () => ({
      id: nextId.current++,
      emoji: REACTIONS[Math.floor(Math.random() * REACTIONS.length)],
      left: 4 + Math.random() * 92,
      delay: Math.random() * (burst.size === 'big' ? 600 : 250),
    }))
    setFloaters((f) => [...f, ...fresh])
    const ids = new Set(fresh.map((f) => f.id))
    timers.current.push(window.setTimeout(() => setFloaters((f) => f.filter((x) => !ids.has(x.id))), 2800))
  }, [burst])

  return (
    <div className="relative h-20 overflow-visible" aria-hidden>
      {floaters.map((f) => (
        <span
          key={f.id}
          className="rb-float pointer-events-none absolute bottom-8 text-2xl"
          style={{ left: `${f.left}%`, animationDelay: `${f.delay}ms` }}
        >
          {f.emoji}
        </span>
      ))}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between px-2">
        {Array.from({ length: PEOPLE }, (_, i) => (
          <div key={i} style={{ transform: `scale(${0.85 + ((i * 7) % 5) * 0.06})` }}>
            <div
              className={cn('flex flex-col items-center', hyped && 'rb-bob')}
              style={{ animationDelay: `${(i % 4) * 0.07}s`, ['--bob' as string]: `${BEAT_SECONDS}s` }}
            >
              <div className="h-4 w-4 rounded-full bg-muted-foreground/40" />
              <div className="mt-0.5 h-5 w-8 rounded-t-full bg-muted-foreground/25" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
