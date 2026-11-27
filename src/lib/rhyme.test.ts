import { describe, expect, it } from 'vitest'
import { analyzeVerse, rhymeKey } from './rhyme'

describe('rhymeKey', () => {
  it('matches common end rhymes by sound, not just letters', () => {
    expect(rhymeKey('time')).toBe(rhymeKey('rhyme'))
    expect(rhymeKey('fire')).toBe(rhymeKey('higher'))
    expect(rhymeKey('battle')).toBe(rhymeKey('rattle'))
    expect(rhymeKey('kills')).toBe(rhymeKey('chilled'))
    expect(rhymeKey('bars')).toBe(rhymeKey('stars'))
  })

  it('does not match unrelated endings', () => {
    expect(rhymeKey('fire')).not.toBe(rhymeKey('flow'))
    expect(rhymeKey('boss')).not.toBe(rhymeKey('bars'))
  })
})

describe('analyzeVerse', () => {
  it('scores a rhyming verse above plain prose', () => {
    const bars = analyzeVerse(
      'I spit fire, you are a liar, I go higher\n' +
        'Your whole flow is slow, it is time to retire\n' +
        'I came to kill, step up and get chilled\n' +
        'Every time I rhyme the whole crowd is thrilled',
    )
    const prose = analyzeVerse('hello there\nhow are you today\nthis is a plain sentence\nnothing more to see')
    expect(bars.score).toBeGreaterThan(prose.score)
    expect(bars.endRhymeRate).toBe(1)
    expect(bars.rhymeGroups.length).toBeGreaterThan(0)
  })

  it('handles empty input', () => {
    const s = analyzeVerse('   \n\n')
    expect(s.lineCount).toBe(0)
    expect(s.score).toBe(0)
  })
})
