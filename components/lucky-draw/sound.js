// Small synth: a pentatonic tune that quickens, plus effects. No audio files.
export function createSound() {
  const ctx = new AudioContext()
  const out = ctx.createGain()
  out.gain.value = 0.5
  const tap = ctx.createMediaStreamDestination()
  out.connect(ctx.destination)
  out.connect(tap)
  const scale = [0, 2, 4, 7, 9, 12, 14, 16]
  let next = 0
  let step = 0

  function note(freq, at, len, type = 'triangle', vol = 0.16, slideTo) {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, at)
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + len)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + len + 0.05)
  }
  const semi = (n) => 261.6 * 2 ** (n / 12)

  return {
    stream: tap.stream,
    tick(progress) {
      const now = ctx.currentTime
      if (next < now) next = now + 0.02
      while (next < now + 0.15) {
        const beat = 0.27 - 0.12 * progress
        const pattern = [0, 3, 4, 3, 5, 4, 2, 3, 1, 3, 5, 6, 5, 3, 2, 1]
        note(semi(scale[pattern[step % 16]]), next, 0.3)
        if (step % 4 === 0) note(semi(step % 16 < 8 ? -24 : -17), next, 0.35, 'sine', 0.35)
        if (step % 4 === 2) note(1800, next, 0.04, 'square', 0.02)
        step++
        next += beat
      }
    },
    hazard() { note(140, ctx.currentTime, 1.3, 'sawtooth', 0.16, 900) },
    event(good) { note(good ? 500 : 420, ctx.currentTime, 0.3, 'square', 0.05, good ? 1300 : 130) },
    win() {
      const t = ctx.currentTime
      ;[0, 4, 7, 12, 16, 19, 24].forEach((n, i) => note(semi(n), t + i * 0.1, 1.8, 'triangle', 0.2))
      ;[-12, 0, 4, 7, 12].forEach((n) => note(semi(n), t + 0.8, 3, 'sawtooth', 0.05))
    },
    close() { ctx.close().catch(() => {}) },
  }
}
