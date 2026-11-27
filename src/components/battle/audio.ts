/**
 * All sound is synthesized with the Web Audio API: a boom-bap beat and crowd
 * applause. No audio files to host or license.
 */
import { useEffect, useRef } from 'react'

let shared: AudioContext | null = null
let noiseBuf: AudioBuffer | null = null

function ctx(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  shared ??= new AudioContext()
  void shared.resume()
  return shared
}

function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noiseBuf
}

function burst(c: AudioContext, out: AudioNode, t: number, freq: number, gain: number, len: number, type: BiquadFilterType = 'highpass') {
  const src = c.createBufferSource()
  src.buffer = noise(c)
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  const g = c.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + len)
  src.connect(f).connect(g).connect(out)
  src.start(t, Math.random() * 0.5)
  src.stop(t + len + 0.02)
}

/** Crowd applause: a few hundred tiny filtered noise "claps" that thin out over time. */
export function applause(intensity = 1, seconds = 2.5) {
  const c = ctx()
  if (!c) return
  const out = c.createGain()
  out.gain.value = 0.22 * intensity
  out.connect(c.destination)
  const now = c.currentTime
  const claps = Math.floor(seconds * 55 * intensity)
  for (let i = 0; i < claps; i++) {
    const rel = Math.pow(Math.random(), 1.6) // denser at the start
    const t = now + rel * seconds
    const loud = (0.3 + Math.random() * 0.7) * (1 - rel * 0.75)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900 + Math.random() * 1800
    bp.connect(out)
    burst(c, bp, t, 400, loud, 0.012 + Math.random() * 0.025)
  }
}

const BPM = 88
const KICKS = new Set([0, 7, 10])
const SNARES = new Set([4, 12])
export const BEAT_SECONDS = 60 / BPM

export function useBeat() {
  const timer = useRef<number | null>(null)
  const master = useRef<GainNode | null>(null)

  useEffect(() => () => stop(), [])

  function kick(c: AudioContext, out: AudioNode, t: number) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.frequency.setValueAtTime(140, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14)
    g.gain.setValueAtTime(1, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + 0.42)
  }

  function start() {
    const c = ctx()
    if (!c || timer.current !== null) return
    const m = c.createGain()
    m.gain.value = 0.28 // sits under the voice
    m.connect(c.destination)
    master.current = m
    const sixteenth = 60 / BPM / 4
    let step = 0
    let next = c.currentTime + 0.05
    timer.current = window.setInterval(() => {
      while (next < c.currentTime + 0.15) {
        const t = next + (step % 2 === 1 ? sixteenth * 0.18 : 0)
        if (KICKS.has(step)) kick(c, m, t)
        if (SNARES.has(step)) burst(c, m, t, 1200, 0.7, 0.2)
        if (step % 2 === 0) burst(c, m, t, 7000, step % 4 === 2 ? 0.18 : 0.1, 0.05)
        next += sixteenth
        step = (step + 1) % 16
      }
    }, 25)
  }

  function stop() {
    if (timer.current !== null) window.clearInterval(timer.current)
    timer.current = null
    const c = shared
    const m = master.current
    if (c && m) {
      m.gain.setTargetAtTime(0, c.currentTime, 0.3) // fade out instead of cutting
      setTimeout(() => m.disconnect(), 1500)
    }
    master.current = null
  }

  return { start, stop }
}
