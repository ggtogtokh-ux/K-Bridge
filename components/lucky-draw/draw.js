export const MAX_ENTRIES = 1000

// One entry per line. "Bat*3" gives Bat three entries, "#23 Bat" keeps
// registration number 23, and "#23" on its own is a number-only entry.
export function parseEntries(text) {
  const out = []
  for (const raw of text.split(/[\n,;]+/)) {
    const line = raw.trim()
    if (!line) continue
    const m = line.match(/^(.+?)\s*[*×]\s*(\d{1,4})$/)
    const times = m ? Number(m[2]) : 1
    const id = (m ? m[1] : line).match(/^#(\d+)\s*(.*)$/)
    const entry = id ? { no: Number(id[1]), name: id[2] } : { no: null, name: m ? m[1] : line }
    for (let i = 0; i < times && out.length <= MAX_ENTRIES; i++) out.push(entry)
  }
  return out
}

export const toLine = (e) => (e.no === null ? e.name : `#${e.no} ${e.name}`.trim())
export const sameEntry = (a, b) => a.no === b.no && a.name === b.name

const PAID = 'Төлсөн'
const UNPAID = /^(шилжүүлсэн гэсэн|төлбөр хүлээ|төлөөгүй|цуцал|буцаа)/i

// Turns rows copied from the registration table into "#number name" lines.
// Phone numbers and every other column are dropped, so they never reach the
// screen. Rows that are not marked paid come back separately.
export function importTable(text) {
  const paid = []
  const unpaid = []
  let nameCol = -1
  let statusCol = -1
  for (const row of text.split(/\r?\n/)) {
    if (!row.includes('\t')) {
      if (row.trim()) paid.push(row.trim())
      continue
    }
    const cells = row.split('\t').map((c) => c.trim())
    if (cells.includes('Нэр')) {
      nameCol = cells.indexOf('Нэр')
      statusCol = cells.indexOf('Төлөв')
      continue
    }
    const no = /^\d{1,5}$/.test(cells[0]) ? cells[0] : null
    const found = nameCol >= 0 ? cells[nameCol] : cells.slice(no ? 1 : 0).find((c) => c && !/^[\d\s+-]+$/.test(c))
    const name = (found ?? '').replace(/[,;*×#]+/g, ' ').trim()
    if (!name && !no) continue
    const isPaid = statusCol >= 0 ? cells[statusCol] === PAID : cells.includes(PAID) || !cells.some((c) => UNPAID.test(c))
    ;(isPaid ? paid : unpaid).push(no ? `#${no} ${name}`.trim() : name)
  }
  return { paid, unpaid }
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
