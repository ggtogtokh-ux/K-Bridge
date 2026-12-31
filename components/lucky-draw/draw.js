export const MAX_ENTRIES = 1000

// "Bat*3" gives Bat three entries.
export function parseEntries(text) {
  const out = []
  for (const raw of text.split(/[\n,;\t]+/)) {
    const line = raw.trim()
    if (!line) continue
    const m = line.match(/^(.+?)\s*[*×]\s*(\d{1,4})$/)
    const name = m ? m[1] : line
    const times = m ? Number(m[2]) : 1
    for (let i = 0; i < times && out.length <= MAX_ENTRIES; i++) out.push(name)
  }
  return out
}

function randomBelow(n) {
  const limit = Math.floor(2 ** 32 / n) * n
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return buf[0] % n
}

// Unbiased shuffle. order[0] is the winner; the animation only acts it out.
export function drawOrder(n) {
  const order = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = randomBelow(i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

// How many birds survive each checkpoint. 250 -> 150, 80, 30, 10, 3, 1
export function survivors(n) {
  const rules = [[0.6, 10], [0.32, 8], [0.12, 6], [0.04, 5], [0.012, 3]]
  let prev = n
  const keep = rules.map(([share, min]) => (prev = Math.min(prev, Math.max(min, Math.ceil(n * share)))))
  return [...keep, 1]
}
