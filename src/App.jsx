import { useEffect, useMemo, useRef, useState } from 'react'
import Oled from './Oled.jsx'
import Grid from './Grid.jsx'
import { BUILT_IN } from './pets.js'
import {
  emptyFrame, cloneFrame, deriveFrame2, flipH, shift, isBlank, encodeSprite, decodeSprite, cleanName,
} from './sprite.js'
import { imageToFrame, carveEye } from './process.js'
import { sendPet, sendGoldfish, validCode } from './api.js'
import { GENERATE_URL } from './config.js'

const SAVE_KEY = 'bubbles-studio:v1'
const CODE_KEY = 'bubbles-studio:code'

function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY))
    if (s && s.sprite) { const [a, b] = decodeSprite(s.sprite); return { name: s.name, a, b, goldfish: !!s.goldfish } }
  } catch { /* nothing saved yet */ }
  const g = BUILT_IN[0]
  return { name: g.name, a: cloneFrame(g.a), b: cloneFrame(g.b), goldfish: true }
}

function codeFromHash() {
  const m = /[#&]code=([A-Za-z0-9-]+)/.exec(window.location.hash)
  if (m) {
    try { localStorage.setItem(CODE_KEY, m[1]) } catch { /* private mode */ }
    history.replaceState(null, '', window.location.pathname + window.location.search)
    return m[1]
  }
  return null
}

function initialCode() {
  const fromLink = codeFromHash()
  if (fromLink) return fromLink
  try { return localStorage.getItem(CODE_KEY) || '' } catch { return '' }
}

export default function App() {
  const saved = useMemo(loadSaved, [])
  const [name, setName] = useState(saved.name)
  const [a, setA] = useState(saved.a)
  const [b, setB] = useState(saved.b)
  const [goldfish, setGoldfish] = useState(saved.goldfish)
  const [tab, setTab] = useState(0)
  const [tool, setTool] = useState('draw')
  const [mood, setMood] = useState('normal')
  const [code, setCode] = useState(initialCode)
  const [status, setStatus] = useState(null)
  const [source, setSource] = useState(null)   // an uploaded picture, kept so the threshold can be re-run
  const [threshold, setThreshold] = useState(0.5)
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const history = useRef([])
  const fileInput = useRef(null)

  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ name, goldfish, sprite: encodeSprite(a, b) })) } catch { /* ignore */ }
  }, [name, a, b, goldfish])

  // opening the magic link while the app is already open in this tab
  useEffect(() => {
    const onHash = () => { const c = codeFromHash(); if (c) setCode(c) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const frame = tab === 0 ? a : b
  const setFrame = tab === 0 ? setA : setB
  const snapshot = () => { history.current.push({ a: cloneFrame(a), b: cloneFrame(b), goldfish }); if (history.current.length > 60) history.current.shift() }
  const undo = () => { const h = history.current.pop(); if (h) { setA(h.a); setB(h.b); setGoldfish(h.goldfish) } }
  const edited = () => setGoldfish(false)

  const stroke = (i, v) => { setFrame((f) => { const n = cloneFrame(f); n[i] = v; return n }); edited() }
  const both = (fn) => { snapshot(); setA(fn(a)); setB(fn(b)); edited() }
  const load = (p) => { snapshot(); setName(p.name); setA(cloneFrame(p.a)); setB(cloneFrame(p.b)); setGoldfish(!!p.goldfish); setSource(null); setTab(0) }
  const setFromSilhouette = (f) => { setA(f); setB(deriveFrame2(f)); edited() }

  async function loadPicture(file) {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, 256 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s))
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      snapshot()
      setSource({ data: d.data, w: c.width, h: c.height })
      setFromSilhouette(imageToFrame(d.data, c.width, c.height, threshold))
      setTab(0)
    }
    img.src = url
  }
  const rethreshold = (t) => { setThreshold(t); if (source) setFromSilhouette(imageToFrame(source.data, source.w, source.h, t)) }

  async function generate() {
    if (!prompt.trim() || busy) return
    setBusy(true); setStatus({ kind: 'info', text: 'Drawing your pet…' })
    try {
      const res = await fetch(GENERATE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt.trim() }) })
      if (!res.ok) throw new Error(res.status === 429 ? 'Too many tries - wait a minute' : `Generator said ${res.status}`)
      const { image } = await res.json()          // data URL of a black-on-white side-view silhouette
      const blob = await (await fetch(image)).blob()
      await loadPicture(new File([blob], 'pet.png', { type: blob.type }))
      if (!name || goldfish) setName(cleanName(prompt.trim().split(/\s+/).slice(-1)[0] || 'PET'))
      setStatus({ kind: 'ok', text: 'Here it is - tidy it up in the editor, then send it.' })
    } catch (e) {
      setStatus({ kind: 'err', text: e.message })
    } finally { setBusy(false) }
  }

  async function send(toGoldfish) {
    if (!validCode(code)) return setStatus({ kind: 'err', text: 'Paste your Bubbles pairing code first (12+ letters and numbers).' })
    if (!toGoldfish && isBlank(a) && isBlank(b) && !goldfish) return setStatus({ kind: 'err', text: 'Draw something first.' })
    setBusy(true); setStatus({ kind: 'info', text: 'Sending…' })
    try {
      try { localStorage.setItem(CODE_KEY, code) } catch { /* ignore */ }
      const rev = toGoldfish || goldfish ? await sendGoldfish(code) : await sendPet(code, name || 'PET', a, b)
      setStatus({ kind: 'ok', text: `Sent (#${rev}). Bubbles checks every 10 seconds, so watch the tank.` })
    } catch (e) {
      setStatus({ kind: 'err', text: `Could not send: ${e.message}` })
    } finally { setBusy(false) }
  }

  const pet = goldfish ? null : { a, b }
  return (
    <main>
      <header>
        <h1>Bubbles <span>Studio</span></h1>
        <p>Design a tiny pet and send it to your desk aquarium over WiFi.</p>
      </header>

      <section className="card">
        <Oled pet={pet} name={name || 'PET'} mood={mood} />
        <div className="row">
          <span className="hint">Room:</span>
          {['cold', 'normal', 'warm'].map((m) => (
            <button key={m} className={'chip' + (mood === m ? ' on' : '')} onClick={() => setMood(m)}>{m}</button>
          ))}
        </div>
        <p className="hint center">tap the screen to startle it, like the tilt sensor does</p>
      </section>

      <section className="card">
        <h2>Your pet</h2>
        <label className="field">Name <small>shown on the screen, up to 9 characters</small>
          <input value={name} maxLength={9} onChange={(e) => { setName(cleanName(e.target.value)) }} placeholder="MITTENS" />
        </label>
        <div className="row wrap">
          <span className="hint">Start from:</span>
          {BUILT_IN.map((p) => <button key={p.name} className="chip" onClick={() => load(p)}>{p.goldfish ? 'goldfish' : p.name.toLowerCase()}</button>)}
        </div>

        <div className="row">
          {['Frame 1', 'Frame 2'].map((t, i) => <button key={t} className={'tab' + (tab === i ? ' on' : '')} onClick={() => setTab(i)}>{t}</button>)}
          <span className="hint right">{tab === 1 ? 'faint = frame 1' : 'head faces right'}</span>
        </div>
        <Grid frame={frame} ghost={tab === 1 ? a : null} tool={tool} onStroke={stroke} onCommit={snapshot} />
        <div className="row wrap">
          <button className={'chip' + (tool === 'draw' ? ' on' : '')} onClick={() => setTool('draw')}>✏️ draw</button>
          <button className={'chip' + (tool === 'erase' ? ' on' : '')} onClick={() => setTool('erase')}>⌫ erase</button>
          <button className="chip" onClick={undo}>↶ undo</button>
          <button className="chip" onClick={() => { snapshot(); setFrame(emptyFrame()); edited() }}>clear frame</button>
        </div>
        <div className="row wrap">
          <span className="hint">Move:</span>
          <button className="chip" onClick={() => both((f) => shift(f, -1, 0))}>←</button>
          <button className="chip" onClick={() => both((f) => shift(f, 1, 0))}>→</button>
          <button className="chip" onClick={() => both((f) => shift(f, 0, -1))}>↑</button>
          <button className="chip" onClick={() => both((f) => shift(f, 0, 1))}>↓</button>
          <button className="chip" onClick={() => both(flipH)}>flip</button>
        </div>
        <div className="row wrap">
          <button className="chip" onClick={() => { snapshot(); setB(deriveFrame2(a)); edited() }}>frame 2 from frame 1 (tail wag)</button>
          <button className="chip" onClick={() => { snapshot(); const n = carveEye(a); setA(n); setB(deriveFrame2(n)); edited() }}>add eye</button>
        </div>
      </section>

      <section className="card">
        <h2>Make one from a picture</h2>
        {GENERATE_URL && (
          <div className="row">
            <input className="grow" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="a sleepy orange cat" onKeyDown={(e) => e.key === 'Enter' && generate()} />
            <button className="primary" disabled={busy || !prompt.trim()} onClick={generate}>Generate</button>
          </div>
        )}
        <div className="row wrap">
          <button className="chip" onClick={() => fileInput.current.click()}>📷 upload a picture</button>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && loadPicture(e.target.files[0])} />
          <span className="hint">dark animal on a light background, seen from the side, works best</span>
        </div>
        {source && (
          <label className="field">Detail <small>drag until the shape looks right</small>
            <input type="range" min="0.2" max="0.8" step="0.02" value={threshold} onChange={(e) => rethreshold(+e.target.value)} />
          </label>
        )}
      </section>

      <section className="card">
        <h2>Send to Bubbles</h2>
        <label className="field">Pairing code <small>from your Bubbles config.h - it is the key to your tank</small>
          <input value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="bb-xxxxxxxxxxxxxx" autoCapitalize="off" autoCorrect="off" spellCheck="false" />
        </label>
        <div className="row wrap">
          <button className="primary" disabled={busy} onClick={() => send(false)}>Send to Bubbles</button>
          <button className="chip" disabled={busy} onClick={() => send(true)}>bring back the goldfish</button>
        </div>
        {status && <p className={'status ' + status.kind}>{status.text}</p>}
      </section>

      <footer>
        Bubbles Studio · <a href="https://github.com/hhanng/bubbles-desk-aquarium" target="_blank" rel="noopener">the aquarium</a> · <a href="https://hhanng.github.io/bubbles/" target="_blank" rel="noopener">how it's built</a>
      </footer>
    </main>
  )
}
