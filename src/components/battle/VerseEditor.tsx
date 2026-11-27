/**
 * Four-line verse editor.
 *
 * - Each line is its own input, capped at MAX_LINE_CHARS.
 * - End words that rhyme with another line light up in a shared colour
 *   (deterministic, src/lib/rhyme.ts), with a small pop when a rhyme forms.
 * - While you write, the focused line gets word suggestions from the
 *   suggestWords action: on topic, and rhyming with the line it pairs with
 *   (AABB: line 2 rhymes with line 1, line 4 with line 3).
 */
import { useEffect, useRef, useState } from 'react'
import { Button, cn } from '@/components/ui'
import { callAction } from '@/lib/actions'
import { MAX_LINE_CHARS, MAX_LINES } from '@/lib/battle'
import { rhymeKey } from '@/lib/rhyme'

const PALETTE = ['#f472b6', '#38bdf8', '#facc15', '#4ade80']
const PLACEHOLDERS = ['First line', 'Make this one rhyme with the first', 'Third line', 'Finish strong']

function lastWord(line: string): string {
  const m = line.match(/([A-Za-z'’-]+)[^A-Za-z'’-]*$/)
  return m ? m[1] : ''
}

/** The line this one should rhyme with (AABB), if it has words. */
function rhymeTarget(lines: string[], i: number): string {
  return i % 2 === 1 ? lastWord(lines[i - 1]) : ''
}

export function VerseEditor({
  battleId,
  busy,
  onSubmit,
}: {
  battleId: string
  busy: boolean
  onSubmit: (text: string) => void
}) {
  const [lines, setLines] = useState<string[]>(() => Array(MAX_LINES).fill(''))
  const [focus, setFocus] = useState(0)
  const [suggestions, setSuggestions] = useState<{ key: string; words: string[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const inputs = useRef<Array<HTMLInputElement | null>>([])
  const cache = useRef(new Map<string, string[]>())

  // Rhyme colouring: end-word keys shared by 2+ lines get a colour.
  const keys = lines.map((l) => (lastWord(l).length > 1 ? rhymeKey(lastWord(l)) : ''))
  const groups = [...new Set(keys.filter((k, i) => k && keys.indexOf(k) !== i))]
  const colorOf = new Map(groups.map((k, i) => [k, PALETTE[i % PALETTE.length]]))

  // Suggestions for the focused line. Keyed by line + rhyme target, so they
  // only refetch when what they depend on changes, after a short pause.
  const target = rhymeTarget(lines, focus)
  const pairStarted = focus % 2 === 1 ? Boolean(target) : true
  const sugKey = `${focus}|${target.toLowerCase()}`
  useEffect(() => {
    if (!pairStarted) return
    const cached = cache.current.get(sugKey)
    if (cached) {
      setSuggestions({ key: sugKey, words: cached })
      return
    }
    let stale = false
    const t = window.setTimeout(async () => {
      setLoading(true)
      try {
        const r = await callAction<{ words: string[] }>('suggestWords', { battleId, target, lines })
        if (stale) return
        if (r.words.length) cache.current.set(sugKey, r.words)
        setSuggestions({ key: sugKey, words: r.words })
      } catch {
        if (!stale) setSuggestions(null)
      } finally {
        if (!stale) setLoading(false)
      }
    }, 700)
    return () => {
      stale = true
      window.clearTimeout(t)
    }
    // `lines` is read for context only; refetching on every keystroke would be wasteful.
  }, [sugKey, pairStarted, battleId, target]) // eslint-disable-line

  function setLine(i: number, value: string) {
    setLines((ls) => ls.map((l, j) => (j === i ? value.slice(0, MAX_LINE_CHARS) : l)))
  }

  function pickWord(word: string) {
    const current = lines[focus]
    const next = (current && !current.endsWith(' ') ? `${current} ` : current) + word
    if (next.length > MAX_LINE_CHARS) return
    setLine(focus, next)
    inputs.current[focus]?.focus()
  }

  const filled = lines.filter((l) => l.trim()).length
  const shown = suggestions?.key === sugKey ? suggestions.words : []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {lines.map((line, i) => {
          const word = lastWord(line)
          const color = colorOf.get(keys[i])
          const cut = word ? line.lastIndexOf(word) : line.length
          return (
            <div key={i} className="flex items-center gap-3">
              <span className="w-4 text-right text-sm tabular-nums text-muted-foreground">{i + 1}</span>
              <div
                className={cn(
                  'relative flex-1 rounded-md border bg-background transition-colors',
                  focus === i ? 'border-ring' : 'border-input',
                )}
              >
                {/* Mirror layer: same font and padding as the input, draws the colours behind the caret. */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre px-3 py-2.5 font-mono text-[15px]">
                  {line.slice(0, cut)}
                  {word && (
                    <span
                      key={color ? `${keys[i]}-${color}` : 'plain'}
                      className={cn('rounded-sm', color && 'rb-pop')}
                      style={color ? { color, background: `${color}22` } : undefined}
                    >
                      {word}
                    </span>
                  )}
                  {line.slice(cut + word.length)}
                </div>
                <input
                  ref={(el) => {
                    inputs.current[i] = el
                  }}
                  value={line}
                  maxLength={MAX_LINE_CHARS}
                  placeholder={PLACEHOLDERS[i]}
                  onFocus={() => setFocus(i)}
                  onChange={(e) => setLine(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && i < MAX_LINES - 1) inputs.current[i + 1]?.focus()
                  }}
                  className="relative w-full bg-transparent px-3 py-2.5 font-mono text-[15px] text-transparent caret-foreground outline-none placeholder:text-muted-foreground"
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
              <span
                className={cn(
                  'w-8 text-right text-xs tabular-nums transition-colors',
                  line.length > MAX_LINE_CHARS - 6 ? 'text-warning' : 'text-muted-foreground/60',
                )}
              >
                {MAX_LINE_CHARS - line.length}
              </span>
            </div>
          )
        })}
      </div>

      <div className="min-h-[4.5rem] pl-7">
        <div className="mb-2 text-sm text-muted-foreground">
          {!pairStarted
            ? 'Write line ' + focus + ' first and suggestions will rhyme with it.'
            : target
              ? <>Words that rhyme with <span className="font-medium text-foreground">{target}</span></>
              : 'Words that fit the topic'}
          {loading && <span className="ml-2 inline-block h-3 w-3 animate-spin rounded-full border border-current border-t-transparent align-middle" />}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {shown.map((w, i) => (
            <button
              key={`${sugKey}-${w}`}
              type="button"
              onMouseDown={(e) => e.preventDefault()} // keep focus in the line
              onClick={() => pickWord(w)}
              className="rb-in text-[15px] text-foreground/80 underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button disabled={busy || filled < 2} loading={busy} onClick={() => onSubmit(lines.join('\n'))}>
          Submit
        </Button>
      </div>
    </div>
  )
}
