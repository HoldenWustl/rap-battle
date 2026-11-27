/**
 * Animated score reveal: bars fill one category at a time, totals count up,
 * then the winner and the judge's comments fade in.
 */
import { useEffect, useState } from 'react'
import { cn } from '@/components/ui'
import { CATEGORIES, sideTotal, type JudgeVerdict } from '@/lib/battle'

const COLOR_A = '#f472b6'
const COLOR_B = '#38bdf8'
const STEP_MS = 700
const FILL_MS = 900

function useCountUp(target: number, delayMs: number, run: boolean) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!run) return
    let raf = 0
    const start = performance.now() + delayMs
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / FILL_MS))
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, delayMs, run])
  return value
}

export function Scoreboard({
  verdict,
  nameA,
  nameB,
  onWinner,
}: {
  verdict: JudgeVerdict
  nameA: string
  nameB: string
  onWinner?: () => void
}) {
  const [run, setRun] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setRun(true), 150)
    return () => clearTimeout(t)
  }, [])

  const totalsAt = CATEGORIES.length * STEP_MS
  const winnerAt = totalsAt + FILL_MS + 300

  useEffect(() => {
    if (!run || !onWinner) return
    const t = setTimeout(onWinner, winnerAt)
    return () => clearTimeout(t)
  }, [run]) // eslint-disable-line
  const totalA = useCountUp(sideTotal(verdict.a), totalsAt, run)
  const totalB = useCountUp(sideTotal(verdict.b), totalsAt, run)
  const winnerName = verdict.winner === 'B' ? nameB : nameA

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-4">
        <div className="text-lg font-semibold" style={{ color: COLOR_A }}>
          {nameA}
        </div>
        <div />
        <div className="text-right text-lg font-semibold" style={{ color: COLOR_B }}>
          {nameB}
        </div>

        {CATEGORIES.map(([label, key], i) => {
          const a = verdict.a?.[key] ?? 0
          const b = verdict.b?.[key] ?? 0
          const delay = `${i * STEP_MS}ms`
          return (
            <div key={key} className="contents">
              <Bar value={a} color={COLOR_A} run={run} delay={delay} align="right" />
              <div className="w-24 text-center text-sm text-muted-foreground">{label}</div>
              <Bar value={b} color={COLOR_B} run={run} delay={delay} align="left" />
            </div>
          )
        })}

        <div className="text-4xl font-bold tabular-nums" style={{ color: COLOR_A }}>
          {totalA}
        </div>
        <div className="w-24 text-center text-sm text-muted-foreground">out of 30</div>
        <div className="text-right text-4xl font-bold tabular-nums" style={{ color: COLOR_B }}>
          {totalB}
        </div>
      </div>

      <div
        className={cn('flex flex-col gap-3 transition-all duration-700', run ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0')}
        style={{ transitionDelay: `${winnerAt}ms` }}
      >
        <p
          className={cn('text-4xl font-bold', run && 'rb-pop')}
          style={{ color: verdict.winner === 'B' ? COLOR_B : COLOR_A, animationDelay: `${winnerAt}ms` }}
        >
          {winnerName} wins
        </p>
        {verdict.summary && <p className="text-muted-foreground">{verdict.summary}</p>}
        {verdict.flagged && <p className="text-sm text-warning">One verse was flagged by the judge and scored zero.</p>}
        <div className="grid gap-2 text-sm md:grid-cols-2">
          {verdict.a?.comment && (
            <p>
              <span className="font-semibold">{nameA}:</span> {verdict.a.comment}
            </p>
          )}
          {verdict.b?.comment && (
            <p>
              <span className="font-semibold">{nameB}:</span> {verdict.b.comment}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function Bar({
  value,
  color,
  run,
  delay,
  align,
}: {
  value: number
  color: string
  run: boolean
  delay: string
  align: 'left' | 'right'
}) {
  return (
    <div className={cn('flex items-center gap-2', align === 'right' && 'flex-row-reverse')}>
      <div className={cn('flex h-3 flex-1 overflow-hidden rounded-full bg-muted', align === 'right' && 'justify-end')}>
        <div
          className="h-full rounded-full transition-[width] ease-out"
          style={{ width: run ? `${value * 10}%` : '0%', background: color, transitionDuration: `${FILL_MS}ms`, transitionDelay: delay }}
        />
      </div>
      <span
        className="w-6 text-center text-sm tabular-nums transition-opacity"
        style={{ opacity: run ? 1 : 0, transitionDelay: delay }}
      >
        {value}
      </span>
    </div>
  )
}
