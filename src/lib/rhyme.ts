/**
 * Deterministic rhyme analysis.
 *
 * Runs in both places on purpose:
 *   - the browser, so a rapper sees the meter and rhyme colours live while writing;
 *   - the worker (submitVerse), so the numbers handed to the AI judge are
 *     computed server-side and cannot be faked by a client.
 *
 * It is spelling-based, not phonetic: "time"/"rhyme" and "fire"/"higher" are
 * caught, "though"/"slow" is not. A CMU pronouncing dictionary would fix that
 * (listed under "next steps" in the README) but is ~3 MB, so the tradeoff was
 * a small heuristic that is explainable and unit-tested.
 */

export interface LineInfo {
  text: string
  /** Rhyme key of the line's last word, or '' for an empty line. */
  endKey: string
}

export interface RhymeStats {
  lines: LineInfo[]
  lineCount: number
  wordCount: number
  /** Share of lines whose ending rhymes with a line within two lines of it (0..1). */
  endRhymeRate: number
  /** Line pairs whose last two vowel sounds both match (multisyllabic rhymes). */
  multis: number
  /** Words that rhyme with another word inside the same line. */
  internal: number
  /** Unique words / total words (0..1). */
  vocabulary: number
  /** Weighted 0-10 summary of the numbers above. */
  score: number
  /** End keys that appear on 2+ lines, i.e. the ones worth colouring. */
  rhymeGroups: string[]
}

const VOWELS = 'aeiouy'

function words(line: string): string[] {
  return line
    .toLowerCase()
    .replace(/[^a-z'\s-]/g, ' ')
    .replace(/['-]/g, '')
    .split(/\s+/)
    .filter(Boolean)
}

/** Spelling tweaks so common rap endings compare by sound, roughly. */
function normalizeWord(word: string): string {
  let w = word
  if (w.endsWith("in'")) w = w.slice(0, -1) + 'g'
  if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2) // chilled -> chill
  if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1) // bars -> bar
  if (/[^aeiouy]le$/.test(w)) w = w.slice(0, -2) + 'l' // battle -> battl
  else if (w.length > 3 && /[^aeiouy]e$/.test(w)) w = w.slice(0, -1) // silent e
  w = w.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/igh/g, 'i').replace(/y/g, 'i')
  w = w.replace(/ie$/, 'i').replace(/ier$/, 'ir').replace(/er$/, 'r')
  return w
}

/** Vowel groups with their trailing consonants: "battle" -> ["at", "e"]-ish chunks. */
function vowelChunks(word: string): string[] {
  const w = normalizeWord(word)
  const chunks: string[] = []
  let i = 0
  while (i < w.length) {
    if (VOWELS.includes(w[i])) {
      let j = i
      while (j < w.length && VOWELS.includes(w[j])) j++
      let k = j
      while (k < w.length && !VOWELS.includes(w[k])) k++
      chunks.push(w.slice(i, k))
      i = k
    } else {
      i++
    }
  }
  return chunks
}

/** Last vowel sound plus what follows it: "fire" -> "ir", "liar" -> "ar". */
export function rhymeKey(word: string): string {
  const chunks = vowelChunks(word)
  if (chunks.length === 0) return ''
  // Collapse doubled consonants so "hitter"/"glitter" and "kill"/"chill" match.
  return chunks[chunks.length - 1].replace(/(.)\1+/g, '$1')
}

/** Last two vowel sounds across the end of a line, for multisyllabic matches. */
function multiKey(lineWords: string[]): string {
  const tail = lineWords.slice(-2).flatMap(vowelChunks)
  if (tail.length < 2) return ''
  return tail
    .slice(-2)
    .map((c) => c.replace(/[^aeiou].*$/, '')) // compare the vowels only
    .join('|')
}

export function analyzeVerse(text: string): RhymeStats {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const lineWords = rawLines.map(words)
  const lines: LineInfo[] = rawLines.map((t, i) => {
    const ws = lineWords[i]
    return { text: t, endKey: ws.length ? rhymeKey(ws[ws.length - 1]) : '' }
  })

  const allWords = lineWords.flat()
  const wordCount = allWords.length
  const vocabulary = wordCount ? new Set(allWords).size / wordCount : 0

  // End rhymes: a line counts if a neighbour within two lines shares its key.
  let rhymedLines = 0
  lines.forEach((line, i) => {
    if (!line.endKey) return
    for (let j = Math.max(0, i - 2); j <= Math.min(lines.length - 1, i + 2); j++) {
      if (j !== i && lines[j].endKey === line.endKey) {
        rhymedLines++
        return
      }
    }
  })
  const endRhymeRate = lines.length ? rhymedLines / lines.length : 0

  // Multis: adjacent-ish line pairs whose last two vowel sounds match.
  let multis = 0
  const mKeys = lineWords.map(multiKey)
  for (let i = 0; i < mKeys.length; i++) {
    for (let j = i + 1; j <= Math.min(mKeys.length - 1, i + 2); j++) {
      if (mKeys[i] && mKeys[i] === mKeys[j]) multis++
    }
  }

  // Internal rhymes: words (3+ letters) sharing a key inside one line.
  let internal = 0
  for (const ws of lineWords) {
    const counts = new Map<string, number>()
    for (const w of ws) {
      if (w.length < 3) continue
      const k = rhymeKey(w)
      if (k.length < 2) continue
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    for (const c of counts.values()) if (c > 1) internal += c
  }

  const keyCounts = new Map<string, number>()
  for (const l of lines) if (l.endKey) keyCounts.set(l.endKey, (keyCounts.get(l.endKey) ?? 0) + 1)
  const rhymeGroups = [...keyCounts.entries()].filter(([, c]) => c > 1).map(([k]) => k)

  const raw =
    endRhymeRate * 4 + Math.min(multis, 4) * 0.75 + Math.min(internal, 8) * 0.25 + vocabulary * 1.5
  const lengthFactor = Math.min(1, lines.length / 4) // a one-liner can't max the meter
  const score = Math.round(Math.min(10, raw * lengthFactor) * 10) / 10

  return {
    lines,
    lineCount: lines.length,
    wordCount,
    endRhymeRate,
    multis,
    internal,
    vocabulary,
    score,
    rhymeGroups,
  }
}

/** Compact numbers for the judge prompt and the scorecard. */
export function statsSummary(s: RhymeStats) {
  return {
    lines: s.lineCount,
    words: s.wordCount,
    endRhymePct: Math.round(s.endRhymeRate * 100),
    multis: s.multis,
    internalRhymes: s.internal,
    vocabularyPct: Math.round(s.vocabulary * 100),
    rhymeMeter: s.score,
  }
}
