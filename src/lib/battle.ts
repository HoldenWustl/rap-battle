/**
 * Shared battle types and helpers, used by the worker actions and the pages.
 */

/** One verse each. The structure supports more rounds, but one keeps the game short. */
export const ROUNDS = 1
export const MAX_LINES = 4
export const MAX_LINE_CHARS = 48
export const MAX_VERSE_CHARS = MAX_LINES * (MAX_LINE_CHARS + 1)
export const MAX_TOPIC_CHARS = 80

export type BattleStatus = 'waiting' | 'writing' | 'judging' | 'final'
export type Side = 'A' | 'B'

export interface BattleData {
  code: string
  topic: string
  status: BattleStatus
  playerA: string
  playerB: string
  nameA: string
  nameB: string
  lockedA: string
  lockedB: string
  roundsJson: string
  judgeJson: string
}

export interface RevealedRound {
  a: string
  b: string
}

export interface JudgeSide {
  flow: number
  wordplay: number
  punchlines: number
  comment: string
}

export interface JudgeVerdict {
  a?: JudgeSide
  b?: JudgeSide
  winner?: Side
  summary?: string
  flagged?: boolean
  error?: string
}

export interface VerseData {
  battleId: string
  round: string
  side: Side
  text: string
}

export const CATEGORIES: Array<[label: string, key: 'flow' | 'wordplay' | 'punchlines']> = [
  ['Flow', 'flow'],
  ['Wordplay', 'wordplay'],
  ['Punchlines', 'punchlines'],
]

export function parseRounds(json: string | undefined | null): RevealedRound[] {
  if (!json) return []
  try {
    const v = JSON.parse(json)
    return Array.isArray(v) ? (v as RevealedRound[]) : []
  } catch {
    return []
  }
}

export function parseVerdict(json: string | undefined | null): JudgeVerdict | null {
  if (!json) return null
  try {
    const v = JSON.parse(json)
    return v && typeof v === 'object' ? (v as JudgeVerdict) : null
  } catch {
    return null
  }
}

/** The round currently being written (1-based). */
export function currentRound(b: Pick<BattleData, 'roundsJson'>): number {
  return Math.min(ROUNDS, parseRounds(b.roundsJson).length + 1)
}

export function sideTotal(s: JudgeSide | undefined): number {
  if (!s) return 0
  return (s.flow || 0) + (s.wordplay || 0) + (s.punchlines || 0)
}
