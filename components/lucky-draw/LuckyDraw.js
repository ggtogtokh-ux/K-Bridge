'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { TEXT, fill } from './text'
import { MAX_ENTRIES, parseEntries } from './draw'
import { createShow } from './show'
import { createSound } from './sound'

const SAMPLE = ['Бат', 'Сараа', 'Тэмүүлэн', 'Номин', 'Ганаа', 'Өлзий', 'Үүрээ', 'Болд', 'Мишээл', 'Дөлгөөн', 'Энхжин', 'Хулан', 'Төгөлдөр', 'Анужин', 'Билгүүн']
const sampleNames = () => Array.from({ length: 250 }, (_, i) => `${SAMPLE[i % SAMPLE.length]} ${i + 1}`).join('\n')

function startRecording(canvas, sound, onReady) {
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m))
  const stream = canvas.captureStream(30)
  sound?.stream.getAudioTracks().forEach((a) => stream.addTrack(a))
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10_000_000 })
  const chunks = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  rec.onstop = () => onReady({ url: URL.createObjectURL(new Blob(chunks, { type })), ext: type.includes('mp4') ? 'mp4' : 'webm' })
  rec.start(1000)
  return rec
}

const FRAME = {
  fill: 'h-full w-full',
  '32:9': 'aspect-[32/9] w-full max-h-full',
  '9:16': 'aspect-[9/16] h-full max-w-full',
}

export default function LuckyDraw({ locale, font }) {
  const T = TEXT[locale]
  const canvas = useRef(null)
  const show = useRef(null)
  const run = useRef({ list: [], sound: null, rec: null, timer: 0 })
  const [names, setNames] = useState('')
  const [seconds, setSeconds] = useState(120)
  const [format, setFormat] = useState('fill') // fill | 32:9 | 9:16
  const [withSound, setWithSound] = useState(true)
  const [record, setRecord] = useState(false)
  const [phase, setPhase] = useState('setup') // setup | run | done
  const [winner, setWinner] = useState('')
  const [error, setError] = useState('')
  const [video, setVideo] = useState(null)

  const entries = useMemo(() => parseEntries(names), [names])
  const repeated = entries.length - new Set(entries).size

  useEffect(() => {
    const box = canvas.current
    const live = run.current
    const s = createShow(box, {
      text: T,
      font,
      onDone: (i) => {
        setWinner(live.list[i])
        setPhase('done')
        // Keep filming the celebration for a moment.
        if (live.rec) live.timer = setTimeout(() => live.rec?.state === 'recording' && live.rec.stop(), 9000)
      },
    })
    show.current = s
    const fit = () => s.resize(box.clientWidth * devicePixelRatio, box.clientHeight * devicePixelRatio)
    // Resizing mid-recording would break the video file.
    const ro = new ResizeObserver(() => live.rec?.state !== 'recording' && fit())
    ro.observe(box)
    fit()
    s.play()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      ro.disconnect()
      s.destroy()
      clearTimeout(live.timer)
      live.sound?.close()
      document.body.style.overflow = overflow
    }
  }, [T, font])

  function cleanUp() {
    const r = run.current
    clearTimeout(r.timer)
    if (r.rec?.state === 'recording') {
      r.rec.onstop = null
      r.rec.stop()
    }
    r.sound?.close()
    r.sound = r.rec = null
    if (video) URL.revokeObjectURL(video.url)
    setVideo(null)
  }

  async function launch(list) {
    if (list.length < 2) {
      backToSetup()
      return setError(T.need)
    }
    if (list.length > MAX_ENTRIES) return setError(fill(T.tooMany, { n: MAX_ENTRIES }))
    setError('')
    cleanUp()
    const r = run.current
    r.list = list
    r.sound = withSound ? createSound() : null
    setPhase('run')
    const glyphs = list.join('') + JSON.stringify(T)
    await Promise.all([600, 700, 800].map((w) => document.fonts.load(`${w} 40px ${font}`, glyphs))).catch(() => {})
    if (record && window.MediaRecorder) r.rec = startRecording(canvas.current, r.sound, setVideo)
    show.current.start(list, seconds, r.sound)
  }

  function backToSetup() {
    cleanUp()
    show.current.toIdle()
    setPhase('setup')
  }

  function withoutWinner() {
    const list = entries.filter((n) => n !== winner)
    setNames(list.join('\n'))
    launch(list)
  }

  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd84d]'
  const chip = (on) =>
    `min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${focus} ${on ? 'bg-white text-[#2a1658]' : 'bg-white/10 text-white hover:bg-white/20'}`
  const primary = `min-h-12 rounded-full bg-[#ffd84d] px-7 font-extrabold text-[#2a1658] transition-colors hover:bg-[#ffe684] ${focus}`
  const secondary = `inline-flex min-h-12 items-center rounded-full bg-[#1b1650]/85 px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2c2470] ${focus}`

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-[#0c0a2a]" style={{ fontFamily: font }}>
      <canvas ref={canvas} role="img" aria-label={T.title} className={FRAME[format]} />

      {phase === 'setup' && (
        <form
          onSubmit={(e) => { e.preventDefault(); launch(entries) }}
          className="absolute inset-0 overflow-y-auto p-4 sm:p-8"
        >
          <div className="flex w-full max-w-md flex-col gap-5 rounded-3xl bg-[#1b1650]/90 p-6 text-white sm:p-7">
            <div>
              <h1 className="text-3xl font-extrabold leading-tight text-balance">{T.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-[#cfcaf5]">{T.lead}</p>
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <label htmlFor="draw-names" className="font-bold">{T.names}</label>
                <span className="text-sm tabular-nums text-[#cfcaf5]">{fill(T.count, { n: entries.length })}</span>
              </div>
              <textarea
                id="draw-names" rows={7} value={names} placeholder={T.placeholder} spellCheck={false}
                onChange={(e) => { setNames(e.target.value); setError('') }}
                className={`block w-full resize-y rounded-2xl bg-[#0f0c36] p-4 leading-relaxed text-white placeholder:text-[#9690cc] ${focus}`}
              />
              <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                <button type="button" onClick={() => setNames(sampleNames())} className={`rounded py-1 text-[#ffd84d] underline underline-offset-4 ${focus}`}>{T.sample}</button>
                {repeated > 0 && <span className="text-[#cfcaf5]">{fill(T.dup, { n: repeated })}</span>}
              </div>
            </div>

            <fieldset>
              <legend className="mb-2 font-bold">{T.duration}</legend>
              <div className="flex flex-wrap gap-2">
                {[30, 60, 120, 180].map((s) => (
                  <button key={s} type="button" aria-pressed={seconds === s} onClick={() => setSeconds(s)} className={chip(seconds === s)}>
                    {s < 60 ? `${s} ${T.sec}` : `${s / 60} ${T.min}`}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 font-bold">{T.format}</legend>
              <div className="flex flex-wrap gap-2">
                {[['fill', T.wide], ['32:9', '32:9 LED'], ['9:16', T.reels]].map(([id, name]) => (
                  <button key={id} type="button" aria-pressed={format === id} onClick={() => setFormat(id)} className={chip(format === id)}>{name}</button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={withSound} onChange={(e) => setWithSound(e.target.checked)} className="size-5 accent-[#ffd84d]" />{T.sound}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="size-5 accent-[#ffd84d]" />{T.record}</label>
            </div>

            <div>
              <button type="submit" className={`${primary} w-full text-lg`}>{T.start}</button>
              <p role="alert" className="mt-2 text-sm font-semibold text-[#ffb3a7] empty:hidden">{error}</p>
              <p className="mt-3 text-xs leading-relaxed text-[#cfcaf5]">{T.note}</p>
            </div>
          </div>
        </form>
      )}

      {phase === 'run' && (
        <button type="button" onClick={backToSetup} className={`${secondary} absolute right-4 top-4 opacity-60 hover:opacity-100 focus-visible:opacity-100`}>{T.stop}</button>
      )}

      {phase === 'done' && (
        <div className="absolute inset-x-0 bottom-5 flex flex-wrap items-center justify-center gap-2 px-4">
          <p role="status" className="sr-only">{T.winner}: {winner}</p>
          {video && <a href={video.url} download={`lucky-draw.${video.ext}`} className={`${primary} inline-flex items-center`}>{T.save}</a>}
          <button type="button" onClick={withoutWinner} className={secondary}>{T.without}</button>
          <button type="button" onClick={() => launch(entries)} className={secondary}>{T.again}</button>
          <button type="button" onClick={backToSetup} className={secondary}>{T.edit}</button>
        </div>
      )}
    </div>
  )
}
