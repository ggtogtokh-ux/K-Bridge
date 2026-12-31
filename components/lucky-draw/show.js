import { drawOrder, survivors } from './draw'
import { fill } from './text'

const CHECKS = [0.18, 0.36, 0.54, 0.72, 0.87, 1] // checkpoints, as a share of the run
const BIOME_AT = [0.29, 0.57, 0.76] // when Gobi, sea and Seoul arrive
const VILLAINS = ['🦅', '🌪️', '🐪', '🐋', '🛸']
const SPEED = 230
const SCARVES = ['#ff5d5d', '#ffc83d', '#3ddbb4', '#5aa9ff', '#ff8fc7', '#b48cff']
const SKY = [
  [[38, 40, 98], [140, 78, 138], [255, 176, 112]],
  [[24, 30, 82], [98, 62, 124], [240, 132, 110]],
  [[10, 28, 70], [24, 84, 122], [120, 196, 190]],
  [[10, 12, 44], [42, 36, 104], [168, 84, 150]],
]
const LAND = [
  [[126, 82, 132], [78, 58, 112], [40, 36, 78]],
  [[166, 88, 104], [116, 62, 88], [62, 38, 70]],
  [[34, 72, 108], [22, 54, 90], [14, 36, 68]],
  [[52, 46, 104], [28, 28, 74], [14, 16, 46]],
]
const FACTOR = [0.12, 0.38, 0.8]

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a, b, k) => a + (b - a) * k
const ease = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k) }
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k))
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
const rand = (a, b) => a + Math.random() * (b - a)

export function createShow(canvas, { text, font, onDone }) {
  let c = canvas.getContext('2d')
  let W = 1600, H = 900, scale = 1
  const ultra = () => W / H > 2.4
  let mode = 'idle'
  let t = 0, D = 120, S = 0, last = 0, raf = 0, endT = 0
  let birds = [], keep = [], names = []
  let events = [], sparks = [], banner = null, hazard = null, ticker = null
  let passed = 0, sound = null, shownAlive = 0
  const idle = Array.from({ length: 16 }, (_, i) => makeBird(i, ''))

  function makeBird(i, name) {
    return {
      i, name, rank: 0, y: rand(0, 1), slot: rand(0, 1),
      w: [rand(0.35, 0.6), rand(0.7, 1.1), rand(1.2, 1.7)], p: [rand(0, 7), rand(0, 7), rand(0, 7)],
      targets: [], flap: rand(8, 13), scarf: SCARVES[i % SCARVES.length], hat: (i * 7 + 3) % 6,
      out: -1, outAt: Infinity, star: [rand(0.03, 0.97), rand(0.04, 0.5)], push: 0, pushUntil: 0, icon: '',
      sx: 0, sy: 0,
    }
  }

  // entries: { label, big, sub } - in flight, on the winner screen, and below it
  function start(entries, duration, snd) {
    names = entries
    D = duration
    sound = snd
    t = 0; S = 0; passed = 0; endT = 0
    sparks = []; ticker = null; hazard = null
    keep = survivors(entries.length)
    birds = entries.map((e, i) => ({ ...makeBird(i, e.label), big: e.big, sub: e.sub }))
    drawOrder(entries.length).forEach((idx, rank) => { birds[idx].rank = rank })
    for (const b of birds) {
      keep.forEach((k, s) => {
        if (s === keep.length - 1) b.targets[s] = b.rank === 0 ? 0.97 : 0.97 - 0.09 * b.rank
        else b.targets[s] = b.rank < k ? rand(0.48, 0.92) : rand(0.02, 0.36)
      })
      b.out = keep.findIndex((k) => b.rank >= k)
      if (b.out >= 0 && b.out < keep.length - 1) b.outAt = CHECKS[b.out] * D + rand(-0.5, 1.4)
    }
    respace(entries.length)
    // Comedy events, kept clear of the checkpoints.
    events = []
    const gap = Math.max(3.2, D / 26)
    for (let at = 3.5; at < D * 0.95; at += gap) {
      if (CHECKS.every((k) => at < k * D - 3.5 || at > k * D + 2)) events.push({ at, kind: (Math.random() * 8) | 0 })
    }
    banner = { text: text.go, at: 0 }
    shownAlive = entries.length
    mode = 'run'
  }

  function respace(k) {
    const live = birds.filter((b) => b.rank < k)
    for (let i = live.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [live[i], live[j]] = [live[j], live[i]] }
    live.forEach((b, i) => { b.slot = live.length === 1 ? 0.5 : i / (live.length - 1) })
  }

  function score(b) {
    const pace = mode === 'idle' ? 0.5 : 1
    const w = 0.52 + 0.2 * Math.sin(b.w[0] * t * pace + b.p[0]) + 0.13 * Math.sin(b.w[1] * t * pace + b.p[1]) + 0.05 * Math.sin(b.w[2] * t * pace + b.p[2])
    if (mode === 'idle') return w
    const u = t / D
    let s = CHECKS.findIndex((k) => u < k)
    if (s < 0) s = CHECKS.length - 1
    const from = s ? CHECKS[s - 1] : 0
    const k = clamp((u - from) / (CHECKS[s] - from))
    const free = 1 - ease(s === 5 ? 0.62 : 0.5, 1, k)
    const wander = clamp(w + b.push * free, 0.02, 0.98)
    const open = lerp(s ? b.targets[s - 1] : 0.1, wander, ease(0, 0.3, k))
    return lerp(open, b.targets[s], 1 - free)
  }

  function update(dt) {
    t += dt
    const v = mode === 'idle' ? 50 : mode === 'done' ? SPEED * 0.12 : SPEED
    S += v * dt
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 110 * dt; s.vx *= 0.985; s.life -= dt }
    sparks = sparks.filter((s) => s.life > 0)
    if (mode === 'idle') return

    for (const b of birds) {
      b.y += (b.slot - b.y) * Math.min(1, dt * 1.6)
      const aim = t < b.pushUntil ? b.pushTo : 0
      b.push += (aim - b.push) * Math.min(1, dt * 2)
    }
    if (mode === 'run') {
      const u = t / D
      sound?.tick(u)
      if (passed < 5 && !hazard && t > CHECKS[passed] * D - 1.6 && keep[passed] < (passed ? keep[passed - 1] : names.length)) {
        hazard = { at: t, icon: VILLAINS[passed], kind: passed }
        banner = { text: text.hazards[passed], at: t }
        sound?.hazard()
      }
      if (passed < 5 && u >= CHECKS[passed]) {
        const before = passed ? keep[passed - 1] : names.length
        if (keep[passed] < before) { banner = { text: fill(text.remain, { n: keep[passed] }), at: t + 1.2 }; respace(keep[passed]) }
        passed++
      }
      if (hazard && t - hazard.at > 3.4) hazard = null
      if (events.length && t > events[0].at) {
        const e = events.shift()
        const [icon, line, dir] = text.events[e.kind]
        const live = birds.filter((b) => b.rank < (keep[passed] ?? 1) || t < b.outAt - 5)
        const pool = live.length ? live : birds.filter((b) => b.rank < keep[passed - 1])
        const b = pool[(Math.random() * pool.length) | 0]
        b.pushTo = dir * 0.42; b.pushUntil = t + 3; b.icon = icon
        ticker = { b, icon, text: fill(line, { name: b.name }), at: t }
        sound?.event(dir > 0)
      }
      if (u >= 1) {
        mode = 'done'; endT = t; hazard = null; ticker = null; banner = null
        for (const b of birds) if (b.rank > 0 && b.outAt === Infinity) b.outAt = t + rand(0.2, 1)
        sound?.win()
        onDone(birds.find((b) => b.rank === 0).i)
      }
    } else if (t - endT < 60 && Math.random() < dt * (t - endT < 9 ? 3.2 : 1)) firework()
    shownAlive = birds.reduce((n, b) => n + (t < b.outAt ? 1 : 0), 0)
  }

  function firework() {
    const x = rand(0.08, 0.92) * W, y = rand(0.08, 0.45) * H
    const col = SCARVES[(Math.random() * 6) | 0]
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2, r = rand(150, 230) * (i % 2 ? 1 : 0.6)
      sparks.push({ x, y, vx: Math.cos(a) * r, vy: Math.sin(a) * r, life: rand(0.9, 1.7), col: i % 2 ? col : '#fff3cf' })
    }
  }

  // ---------- scenery ----------
  const biome = () => (mode === 'idle' ? 0 : BIOME_AT.reduce((n, b) => n + ease(b - 0.035, b + 0.035, S / (SPEED * D)), 0))
  const blend = (table, b, i) => { const k = Math.min(2, Math.floor(b)); return mix(table[k][i], table[k + 1][i], b - k) }

  // Weights of the four biomes at a world x, so new land scrolls in from the right.
  function weights(wx, f) {
    if (mode === 'idle') return [1, 0, 0, 0]
    const e = BIOME_AT.map((b) => { const at = b * SPEED * D * f + W * 0.55; return ease(at - 160, at + 160, wx) })
    return [1 - e[0], e[0] - e[1], e[1] - e[2], e[2]]
  }
  const sin = Math.sin
  const HILL = [
    (x) => 150 + 55 * sin(x * 0.004) + 28 * sin(x * 0.0105 + 1),
    (x) => 95 + 38 * sin(x * 0.0055 + 2) + 16 * sin(x * 0.013),
    (x) => 48 + 20 * sin(x * 0.006 + 4) + 8 * sin(x * 0.015),
  ]
  const DUNE = (x, l) => {
    const p = (x / [520, 430, 380][l]) % 1
    const rise = p < 0.7 ? Math.sin((p / 0.7) * Math.PI / 2) ** 1.6 : Math.cos(((p - 0.7) / 0.3) * Math.PI / 2) ** 0.8
    return [70, 45, 20][l] + [95, 70, 40][l] * rise
  }
  const PEAK = (x) => 90 + 60 * Math.abs(sin(x * 0.006)) + 40 * Math.abs(sin(x * 0.013 + 1))
  const towerX = () => S_END() * FACTOR[0] + W * 0.27
  const S_END = () => SPEED * D

  function height(l, wx) {
    const w = weights(wx, FACTOR[l])
    let seoul = [PEAK(wx), 40, -60][l]
    if (l === 0) seoul += 130 * Math.exp(-(((wx - towerX()) / 130) ** 2))
    const h = w[0] * HILL[l](wx) + w[1] * DUNE(wx, l) + w[2] * -70 + w[3] * seoul
    // Distant land sinks away over open water, since far layers barely scroll.
    const open = l < 2 ? clamp(1 - Math.abs(biome() - 2)) : 0
    return lerp(h, -70, open)
  }

  function scenery() {
    const b = biome()
    const horizon = H * 0.8
    const g = c.createLinearGradient(0, 0, 0, horizon)
    g.addColorStop(0, rgb(blend(SKY, b, 0))); g.addColorStop(0.55, rgb(blend(SKY, b, 1))); g.addColorStop(1, rgb(blend(SKY, b, 2)))
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    // moon
    const mx = W * 0.8, my = lerp(H * 0.42, H * 0.17, clamp(b / 2)), mr = Math.min(W, H) * 0.075
    const mg = c.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 4)
    mg.addColorStop(0, 'rgba(255,236,200,.4)'); mg.addColorStop(1, 'rgba(255,236,200,0)')
    c.fillStyle = mg; c.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8)
    c.fillStyle = '#fff0cf'; circle(mx, my, mr)
    c.fillStyle = 'rgba(226,196,150,.45)'
    circle(mx - mr * 0.3, my - mr * 0.2, mr * 0.2); circle(mx + mr * 0.3, my + mr * 0.3, mr * 0.14); circle(mx + mr * 0.25, my - mr * 0.4, mr * 0.09)
    stars()
    // water, hidden wherever land rises above the horizon
    const wg = c.createLinearGradient(0, horizon, 0, H)
    wg.addColorStop(0, rgb(mix(blend(SKY, b, 2), [20, 50, 100], 0.45))); wg.addColorStop(1, rgb(blend(LAND, b, 2)))
    c.fillStyle = wg; c.fillRect(0, horizon, W, H - horizon)
    if (b > 1) {
      c.fillStyle = 'rgba(255,240,210,.4)'
      for (let i = 0; i < 26; i++) {
        const y = horizon + 5 + ((i * 7) % (H - horizon)), len = 20 + 40 * hash(i)
        c.fillRect(mx - len / 2 + 26 * sin(t * 1.3 + i * 1.9), y, len, 2)
      }
    }
    for (let l = 0; l < 3; l++) {
      const off = S * FACTOR[l]
      if (l === 1) city(off, horizon)
      if (l === 0) tower(off, horizon)
      c.fillStyle = rgb(blend(LAND, b, l))
      c.beginPath(); c.moveTo(0, H + 80)
      for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, horizon + 24 - height(l, x + off))
      c.lineTo(W + 8, H + 80); c.fill()
      if (l === 1) gers(off, horizon)
    }
    if (mode !== 'idle') bridge(horizon)
  }

  function circle(x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }

  function stars() {
    for (let i = 0; i < 70; i++) {
      c.globalAlpha = 0.2 + 0.35 * Math.abs(sin(t * 0.8 + i))
      c.fillStyle = '#fff'
      c.fillRect(hash(i) * W, hash(i + 99) * H * 0.5, 1.6, 1.6)
    }
    c.globalAlpha = 1
  }

  function gers(off, horizon) {
    const cell = 420
    for (let k = Math.floor(off / cell) - 1; k * cell < off + W + 100; k++) {
      const wx = k * cell + hash(k) * 200
      if (weights(wx, FACTOR[1])[0] < 0.95) continue
      const x = wx - off, y = horizon + 30 - height(1, wx), s = (ultra() ? 1.15 : 0.8) + 0.5 * hash(k + 5)
      c.save(); c.translate(x, y); c.scale(s, s)
      c.fillStyle = '#f7e9d8'
      c.beginPath(); c.moveTo(-34, 0); c.lineTo(-34, -20); c.quadraticCurveTo(-20, -38, 0, -41); c.quadraticCurveTo(20, -38, 34, -20); c.lineTo(34, 0); c.fill()
      c.fillStyle = '#d9604c'; c.fillRect(-34, -21, 68, 4)
      c.fillStyle = '#ffb64a'; c.fillRect(-7, -17, 14, 17)
      c.fillStyle = 'rgba(255,255,255,.22)'
      for (let i = 0; i < 4; i++) { const q = (t * 0.35 + i / 4 + hash(k)) % 1; circle(4 - q * 30, -44 - q * 46, 3 + q * 8) }
      c.restore()
    }
  }

  function tower(off, horizon) {
    const wx = towerX(), x = wx - off
    if (mode === 'idle' || biome() < 2.7 || x < -80 || x > W + 80 || weights(wx, FACTOR[0])[3] < 0.6) return
    const y = horizon + 30 - height(0, wx)
    c.fillStyle = '#e9e2ff'
    c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x - 4, y - 90); c.lineTo(x + 4, y - 90); c.lineTo(x + 7, y); c.fill()
    c.fillStyle = '#ff7eb6'; c.beginPath(); c.roundRect(x - 15, y - 112, 30, 24, 6); c.fill()
    c.fillStyle = '#fff'; c.fillRect(x - 15, y - 102, 30, 4)
    c.fillStyle = '#e9e2ff'; c.fillRect(x - 1.5, y - 165, 3, 54)
    c.fillStyle = `rgba(255,90,90,${0.5 + 0.5 * sin(t * 4)})`; circle(x, y - 166, 4)
  }

  function city(off, horizon) {
    const cell = 54
    for (let k = Math.floor(off / cell) - 1; k * cell < off + W; k++) {
      const w = weights(k * cell, FACTOR[1])[3]
      if (w < 0.1) continue
      const h = (60 + 170 * hash(k) ** 1.5) * w, x = k * cell - off, bw = 34 + 18 * hash(k + 3), y = horizon - h
      c.fillStyle = rgb(mix([34, 32, 84], [62, 50, 120], hash(k + 8)))
      c.fillRect(x, y, bw, h + 20)
      for (let r = 0; r < h / 15 - 1; r++) for (let q = 0; q < 3; q++) {
        const z = hash(k * 31 + r * 7 + q)
        if (z < 0.5) continue
        c.fillStyle = z > 0.93 ? '#7fe3ff' : 'rgba(255,205,120,.85)'
        c.fillRect(x + 6 + (q * (bw - 8)) / 3, y + 8 + r * 15, 6, 7)
      }
    }
  }

  // The finishing pylon meets the leader exactly at the end of the run.
  function bridge(horizon) {
    const deck = H * 0.86, end = S_END() + xOf(0.97) - S, gap = 560
    const from = (BIOME_AT[2] + 0.03) * S_END() + W - S
    if (from > W) return
    c.fillStyle = '#1a1a4c'; c.fillRect(Math.max(0, from), deck, W, 14)
    for (let j = -30; j < 5; j++) {
      const x = end + j * gap
      if (x < from + 40 || x < -gap || x > W + gap) continue
      const goal = j === 0, top = goal ? H * 0.2 : H * 0.5
      c.strokeStyle = goal ? 'rgba(255,214,120,.75)' : 'rgba(190,190,255,.35)'; c.lineWidth = 1.5
      c.beginPath()
      for (let q = 1; q <= 7; q++) { const y = top + 10 + q * 12; c.moveTo(x, y); c.lineTo(x - q * 38, deck); c.moveTo(x, y); c.lineTo(x + q * 38, deck) }
      c.stroke()
      if (goal) {
        const lg = c.createLinearGradient(x - 60, 0, x + 60, 0)
        lg.addColorStop(0, 'rgba(255,214,120,0)'); lg.addColorStop(0.5, `rgba(255,214,120,${0.4 + 0.12 * sin(t * 5)})`); lg.addColorStop(1, 'rgba(255,214,120,0)')
        c.fillStyle = lg; c.fillRect(x - 60, 0, 120, deck)
      }
      c.fillStyle = goal ? '#ffd678' : '#8d8ad8'
      c.beginPath(); c.moveTo(x - 5, top); c.lineTo(x + 5, top); c.lineTo(x + 13, H); c.lineTo(x - 13, H); c.fill()
      if (goal) label('K-BRIDGE', x, top - 14, 20, '#ffe7ae', 800)
    }
    for (let x = end % 40; x < W; x += 40) if (x > from) { c.fillStyle = '#ffd98a'; circle(x, deck + 6, 2.5) }
    c.fillStyle = 'rgba(255,217,138,.13)'; c.fillRect(Math.max(0, from), deck + 20, W, 10)
  }

  // ---------- birds ----------
  const xOf = (s) => W * (0.1 + 0.72 * s)

  // A big flock is drawn from cached sprites; close-ups are drawn live.
  const sprites = new Map()
  function sprite(b, f) {
    const step = Math.round((f + 1) * 4)
    const key = `${b.scarf}${b.hat}|${step}`
    let img = sprites.get(key)
    if (!img) {
      img = document.createElement('canvas')
      img.width = img.height = 200
      const main = c
      c = img.getContext('2d')
      c.translate(90, 105); c.scale(56, 56)
      body(b, step / 4 - 1, 30)
      c = main
      sprites.set(key, img)
    }
    return img
  }

  function bird(b, x, y, s, tilt = 0) {
    const f = sin(t * b.flap + b.p[0])
    c.save(); c.translate(x, y); c.rotate(tilt + 0.07 * sin(t * 3 + b.p[1])); c.scale(s, s)
    if (s < 24) c.drawImage(sprite(b, f), -90 / 56, -105 / 56, 200 / 56, 200 / 56)
    else body(b, f, s)
    c.restore()
  }
  function body(b, f, s) {
    wing(-0.05, f, '#c9cfe8')
    c.strokeStyle = '#ff9d4d'; c.lineWidth = 0.09; c.lineCap = 'round'
    c.beginPath(); c.moveTo(-0.5, 0.25); c.lineTo(-1.05, 0.38); c.moveTo(-0.45, 0.32); c.lineTo(-0.98, 0.52); c.stroke()
    c.fillStyle = '#2b2d52'; c.beginPath(); c.ellipse(-0.62, 0.02, 0.32, 0.17, 0.3, 0, 7); c.fill()
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 0.05, 0.66, 0.47, -0.08, 0, 7); c.fill()
    c.strokeStyle = '#fff'; c.lineWidth = 0.27; c.beginPath(); c.moveTo(0.4, -0.05); c.quadraticCurveTo(0.72, -0.12, 0.8, -0.42); c.stroke()
    c.strokeStyle = b.scarf; c.lineWidth = 0.17; c.beginPath(); c.moveTo(0.5, -0.12); c.lineTo(0.83, -0.05); c.stroke()
    c.beginPath(); c.moveTo(0.55, -0.1); c.quadraticCurveTo(0.2, -0.3, -0.05, -0.18 + 0.14 * sin(t * 9 + b.p[2])); c.stroke()
    c.fillStyle = '#ff9d4d'; c.beginPath(); c.moveTo(1.02, -0.62); c.lineTo(1.52, -0.47); c.lineTo(1.02, -0.4); c.fill()
    c.fillStyle = '#fff'; circle(0.84, -0.55, 0.31)
    if (s > 11) {
      c.fillStyle = '#ff9fae'; circle(0.76, -0.4, 0.08)
      c.fillStyle = '#23254a'; circle(0.95, -0.6, 0.085)
      c.fillStyle = '#fff'; circle(0.98, -0.63, 0.03)
    } else { c.fillStyle = '#23254a'; circle(0.95, -0.6, 0.09) }
    hat(b)
    wing(0.02, f, '#eef1ff')
  }
  function wing(x, f, col) {
    c.fillStyle = col
    c.beginPath(); c.moveTo(x + 0.3, -0.1); c.quadraticCurveTo(x + 0.1, -0.95 * f - 0.1, x - 0.5, -1.15 * f); c.quadraticCurveTo(x - 0.42, -0.35 * f, x - 0.32, 0.02); c.fill()
    c.fillStyle = '#2b2d52'; c.beginPath(); c.ellipse(x - 0.44, -0.98 * f, 0.13, 0.2, 0.5 * f, 0, 7); c.fill()
  }
  function hat(b) {
    const poly = (col, ...p) => { c.fillStyle = col; c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.fill() }
    if (b.hat === 0) { // Mongolian hat
      poly('#3f6fe0', [0.55, -0.8], [0.84, -1.3], [1.13, -0.8]); c.fillStyle = '#5a3a2c'; c.beginPath(); c.roundRect(0.5, -0.88, 0.68, 0.17, 0.08); c.fill(); c.fillStyle = '#ff4d4d'; circle(0.84, -1.32, 0.08)
    } else if (b.hat === 1) { // Santa
      poly('#f24545', [0.56, -0.8], [0.6, -1.22], [0.3, -1.1], [0.75, -1.35], [1.1, -0.8]); c.fillStyle = '#fff'; circle(0.32, -1.08, 0.1); c.beginPath(); c.roundRect(0.52, -0.88, 0.64, 0.16, 0.08); c.fill()
    } else if (b.hat === 2) { // sunglasses
      c.fillStyle = '#15162e'; c.beginPath(); c.roundRect(0.78, -0.72, 0.36, 0.19, 0.06); c.fill(); c.fillRect(0.55, -0.69, 0.3, 0.05)
    } else if (b.hat === 3) { // party hat
      poly(b.scarf, [0.62, -0.8], [0.84, -1.42], [1.06, -0.8]); c.fillStyle = '#fff'; circle(0.84, -1.42, 0.08)
    } else { c.fillStyle = '#e8453c'; c.beginPath(); c.ellipse(0.84, -0.83, 0.2, 0.08, 0, 0, 7); c.fill() }
  }

  function flock() {
    const live = mode === 'idle' ? idle : birds
    const n = mode === 'idle' ? 16 : Math.max(1, shownAlive)
    const narrow = W < 700
    const goal = clamp((ultra() ? 235 : 170) / Math.sqrt(n), 10, narrow ? 32 : ultra() ? 56 : 46)
    flock.size = lerp(flock.size ?? goal, goal, 0.04)
    const size = flock.size
    const top = H * 0.2, band = H * 0.5
    const lead = []
    for (const b of live) {
      const gone = t - b.outAt
      if (gone > 1.6) { // everyone who drops out stays on as a star
        const x = b.star[0] * W, y = b.star[1] * H
        c.fillStyle = b.scarf; c.globalAlpha = 0.5 + 0.5 * sin(t * 2 + b.p[0])
        circle(x, y, 2.4); c.globalAlpha = 1
        continue
      }
      let x = xOf(score(b)), y = top + band * b.y + sin(t * 2 + b.p[2]) * size * 0.25
      if (mode === 'done' && b.rank === 0) continue
      if (gone > 0) {
        const k = ease(0, 1.6, gone)
        x = lerp(x, b.star[0] * W, k); y = lerp(y, b.star[1] * H, k) - sin(k * Math.PI) * 60
        bird(b, x, y, size * (1 - k * 0.8), k * 14)
        continue
      }
      b.sx = x; b.sy = y
      lead.push(b)
    }
    lead.sort((a, b) => a.sx - b.sx)
    for (const b of lead) {
      if (b.push > 0.08) {
        c.strokeStyle = b.scarf; c.lineWidth = size * 0.3; c.lineCap = 'round'; c.globalAlpha = 0.5
        c.beginPath(); c.moveTo(b.sx - size * 0.8, b.sy); c.lineTo(b.sx - size * (1 + b.push * 9), b.sy + 4); c.stroke(); c.globalAlpha = 1
      }
      bird(b, b.sx, b.sy, size, b.push * -0.5)
    }
    if (mode === 'idle') return
    // Names: everyone once 30 or fewer remain, otherwise the front runners.
    const max = narrow ? 14 : 30
    const px = lead.length > 10 ? (ultra() ? 23 : 14) : narrow ? 19 : ultra() ? 38 : 24
    const placed = []
    for (const b of lead.length <= max ? lead : lead.slice(narrow ? -6 : ultra() ? -18 : -10)) {
      const y = b.sy + size * 0.6 + px
      if (lead.length > 10 && placed.some((q) => Math.abs(q[0] - b.sx) < px * 6.5 && Math.abs(q[1] - y) < px)) continue
      placed.push([b.sx, y])
      label(b.name, b.sx, y, px, '#fff', 600, W * 0.36)
    }
    if (ticker && t - ticker.at < 3 && t < ticker.b.outAt) {
      const b = ticker.b, pop = ease(0, 0.25, t - ticker.at)
      emoji(ticker.icon, b.sx, b.sy - size - 26, 46 * pop)
    }
  }

  // ---------- overlays ----------
  function label(s, x, y, px, col, weight = 700, maxW = W * 0.9) {
    c.font = `${weight} ${px}px ${font}`
    const w = c.measureText(s).width
    if (w > maxW) { px = Math.max(9, (px * maxW) / w); c.font = `${weight} ${px}px ${font}` }
    const half = Math.min(w, maxW) / 2
    x = clamp(x, half + 10, Math.max(half + 10, W - half - 10))
    c.textAlign = 'center'; c.lineJoin = 'round'
    c.strokeStyle = 'rgba(16,14,52,.8)'; c.lineWidth = Math.max(3, px * 0.2)
    c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y)
  }
  function emoji(s, x, y, px) {
    if (px < 1) return
    c.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText(s, x, y + px * 0.35)
  }

  function overlays() {
    const narrow = W < 700
    if (hazard) {
      const k = (t - hazard.at) / 3.4, px = Math.min(W, H) * 0.5
      const x = lerp(-px, W + px, k)
      const y = hazard.kind === 3 ? H * 0.95 - sin(k * Math.PI) * H * 0.6 : H * 0.45 + sin(k * 9) * 40
      c.save(); c.translate(x, y)
      if (hazard.kind !== 4) c.scale(-1, 1)
      emoji(hazard.icon, 0, 0, px); c.restore()
    }
    if (mode === 'run') {
      c.textAlign = 'left'
      const big = narrow ? 58 : ultra() ? 130 : 84, x = narrow ? 22 : 40, y = narrow ? 82 : ultra() ? 136 : 104
      c.font = `800 ${big}px ${font}`; c.fillStyle = '#fff'
      c.fillText(String(shownAlive), x, y)
      const w = c.measureText(String(shownAlive)).width
      c.font = `600 ${narrow ? 17 : ultra() ? 36 : 22}px ${font}`; c.fillStyle = 'rgba(255,255,255,.8)'; c.fillText(text.left, x + w + 10, y)
      route(narrow)
      if (ticker && t - ticker.at < 3) label(`${ticker.icon} ${ticker.text}`, W / 2, H - (narrow ? 118 : 96), narrow ? 19 : ultra() ? 46 : 28, '#fff', 700)
    }
    if (banner && t >= banner.at && t - banner.at < 1.7 && mode === 'run') {
      const k = t - banner.at, pop = k < 0.25 ? ease(0, 0.25, k) * 1.12 : 1.12 - 0.12 * ease(0.25, 0.4, k)
      c.globalAlpha = 1 - ease(1.35, 1.7, k)
      c.save(); c.translate(W / 2, H * 0.45); c.rotate(-0.04); c.scale(pop, pop)
      c.font = `800 ${narrow ? 46 : ultra() ? 170 : 92}px ${font}`
      const w = c.measureText(banner.text).width, fit = Math.min(1, (W * 0.88) / w)
      c.scale(fit, fit); c.textAlign = 'center'; c.lineJoin = 'round'
      c.strokeStyle = '#3a1d6e'; c.lineWidth = 18; c.strokeText(banner.text, 0, 0); c.fillStyle = '#ffd84d'; c.fillText(banner.text, 0, 0)
      c.restore(); c.globalAlpha = 1
    }
    for (const s of sparks) { c.globalAlpha = clamp(s.life); c.fillStyle = s.col; circle(s.x, s.y, 2.6) }
    c.globalAlpha = 1
    if (mode === 'done') reveal(narrow)
  }

  function route(narrow) {
    const x0 = W * 0.08, x1 = W * 0.92, y = H - (narrow ? 62 : ultra() ? 58 : 44), at = [0, ...BIOME_AT]
    const u = clamp(t / D)
    c.lineCap = 'round'; c.lineWidth = 5
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke()
    c.strokeStyle = '#ffd84d'; c.beginPath(); c.moveTo(x0, y); c.lineTo(lerp(x0, x1, u), y); c.stroke()
    text.stops.forEach((s, i) => {
      const x = lerp(x0, x1, at[i])
      c.fillStyle = u >= at[i] ? '#ffd84d' : '#aeb0d6'; circle(x, y, 6)
      c.font = `600 ${narrow ? 13 : ultra() ? 24 : 15}px ${font}`; c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,.85)'
      c.fillText(s, x - 6, y + (ultra() ? 36 : 25))
    })
    c.fillStyle = '#fff'; circle(lerp(x0, x1, u), y, 9)
  }

  function reveal(narrow) {
    const b = birds.find((q) => q.rank === 0), k = t - endT, m = ease(0.2, 1.5, k)
    c.fillStyle = `rgba(14,10,46,${0.42 * m})`; c.fillRect(0, 0, W, H)
    const wide = ultra()
    const cx = wide ? W * 0.24 : W / 2, cy = H * (wide ? 0.5 : 0.36), size = lerp(flock.size, narrow ? 82 : wide ? 190 : 118, m)
    c.save(); c.translate(cx, cy); c.rotate(t * 0.15); c.fillStyle = `rgba(255,216,77,${0.14 * m})`
    for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(W, -W * 0.09); c.lineTo(W, W * 0.09); c.fill() }
    c.restore()
    const bx = lerp(xOf(0.97), cx - size * 0.25, m), by = lerp(H * 0.45, cy, m) + sin(t * 2) * 10
    bird({ ...b, hat: 9 }, bx, by, size)
    emoji('👑', bx + size * 0.84, by - size * 1.13, size * 0.62 * m)
    if (k < 1.1) return
    const p = ease(1.1, 1.5, k)
    const tx = wide ? W * 0.64 : W / 2
    const [y1, y2, y3] = wide ? [H * 0.27, H * 0.56, H * 0.7] : [H * 0.6, H * 0.6 + (narrow ? 72 : 112), H * 0.6 + (narrow ? 112 : 160)]
    c.globalAlpha = p
    label(text.winner, tx, y1, narrow ? 26 : wide ? 72 : 34, '#ffd84d', 800)
    c.save(); c.translate(tx, y2); c.scale(1.5 - 0.5 * p, 1.5 - 0.5 * p); c.translate(-tx, 0)
    label(b.big, tx, 0, narrow ? 64 : wide ? 250 : 112, '#fff', 800, W * (wide ? 0.62 : 0.86)); c.restore()
    if (b.sub) label(b.sub, tx, y3, narrow ? 17 : wide ? 44 : 22, '#e4defc', 600)
    c.globalAlpha = 1
  }

  function frame(now) {
    raf = requestAnimationFrame(frame)
    // Keep to real time on slow machines: catch up in small steps. Anything
    // over a second means the tab was hidden, so the show pauses instead.
    let behind = Math.max(0, now - last) / 1000
    if (behind > 1.5) behind = 0.05
    last = now
    while (behind > 0) {
      update(Math.min(0.05, behind))
      behind -= 0.05
    }
    c.setTransform(scale, 0, 0, scale, 0, 0)
    scenery(); flock(); overlays()
  }

  return {
    resize(pw, ph) {
      if (!pw || !ph) return
      const k = Math.min(1, Math.sqrt(4_200_000 / (pw * ph)))
      // Video encoders need even sizes.
      canvas.width = Math.round((pw * k) / 2) * 2; canvas.height = Math.round((ph * k) / 2) * 2
      if (pw < ph) { W = 540; H = (540 * ph) / pw } else { H = 900; W = (900 * pw) / ph }
      scale = canvas.width / W
    },
    play() { last = performance.now(); raf = requestAnimationFrame(frame) },
    start,
    toIdle() { mode = 'idle'; t = 0; S = 0; sparks = []; sound = null },
    destroy() { cancelAnimationFrame(raf) },
  }
}
