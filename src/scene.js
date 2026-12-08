// A line-for-line port of the firmware's drawing, so the preview matches the real OLED.
import { W as PW, H as PH } from './sprite.js'
import { GLYPHS } from './font.js'
import { FISH_R_1, FISH_R_2, FISH_L_1, FISH_L_2, CORAL_BIG, CORAL_SMALL } from './firmware-art.js'

export const SW = 128
export const SH = 64

export function newState() {
  return {
    frame: 0, fishX: 36, fishY: 33, dir: 1, shake: 0,
    bubbles: [
      { x: 12, y: 45, speed: 0.9, phase: 0.0, r: 1, origin: 1 },
      { x: 114, y: 38, speed: 1.1, phase: 1.7, r: 2, origin: 2 },
      { x: 60, y: 30, speed: 1.3, phase: 3.1, r: 2, origin: 0 },
      { x: 64, y: 20, speed: 1.0, phase: 4.5, r: 1, origin: 0 },
      { x: 100, y: 50, speed: 0.8, phase: 2.2, r: 0, origin: 3 },
      { x: 28, y: 42, speed: 0.7, phase: 0.9, r: 1, origin: 3 },
    ],
  }
}

/** mood: 'cold' | 'normal' | 'warm'. pet: {a, b} frames or null for the goldfish. Returns Uint8Array(128*64). */
export function renderFrame(st, { pet, name, clock, tempF, mood }) {
  const buf = new Uint8Array(SW * SH)
  const px = (x, y) => { x |= 0; y |= 0; if (x >= 0 && x < SW && y >= 0 && y < SH) buf[y * SW + x] = 1 }
  const bitmap = (x0, y0, data, w, h) => {
    const bpr = Math.ceil(w / 8)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (data[y * bpr + (x >> 3)] & (0x80 >> (x & 7))) px(x0 + x, y0 + y)
  }
  const circle = (cx, cy, r) => {
    let f = 1 - r, ddx = 1, ddy = -2 * r, x = 0, y = r
    px(cx, cy + r); px(cx, cy - r); px(cx + r, cy); px(cx - r, cy)
    while (x < y) {
      if (f >= 0) { y--; ddy += 2; f += ddy }
      x++; ddx += 2; f += ddx
      px(cx + x, cy + y); px(cx - x, cy + y); px(cx + x, cy - y); px(cx - x, cy - y)
      px(cx + y, cy + x); px(cx - y, cy + x); px(cx + y, cy - x); px(cx - y, cy - x)
    }
  }
  const text = (x, y, s) => {
    for (const ch of s) {
      const g = GLYPHS[ch] || GLYPHS[' ']
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r][c] === '1') px(x + c, y + r)
      x += 6
    }
  }
  const seaweed = (baseX, height, t) => {
    const sway = Math.sin(t * 0.2) * 2.0
    for (let i = 0; i < height; i++) {
      const ratio = i / height
      const sx = Math.trunc(baseX + Math.trunc(Math.sin(ratio * 3.5 + t * 0.25) * (1.8 * ratio) + sway * ratio * 0.5))
      const sy = 61 - i
      px(sx, sy)
      if (i % 4 === 2) px(sx + (Math.floor(i / 4) % 2 === 0 ? 1 : -1), sy)
    }
  }

  const startled = st.shake > 0
  if (st.shake > 0) st.shake--
  st.frame++
  const isCold = mood === 'cold', isWarm = mood === 'warm'
  const speed = startled ? 2.4 : isCold ? 0.55 : isWarm ? 1.8 : 1.2
  st.fishX += st.dir * speed
  if (st.fishX > 96) st.dir = -1
  if (st.fishX < 32) st.dir = 1
  const bobY = Math.trunc(st.fishY + Math.sin(st.frame * 0.28) * 3.0) + (startled ? Math.floor(Math.random() * 5) - 2 : 0)

  // water surface
  const amp = startled ? 2.5 : 1.2, phase = st.frame * (startled ? 0.6 : 0.25)
  for (let x = 0; x < SW; x++) px(x, 11 + Math.trunc(Math.sin(x * 0.22 + phase) * amp))
  // seabed and pebbles
  for (let x = 0; x < SW; x++) px(x, 62)
  for (let x = 3; x < 126; x += 7) px(x, 63)
  for (const p of [24, 48, 62, 78, 94]) { px(p, 61); px(p + 1, 61) }
  // corals and seaweed
  bitmap(4, 48, CORAL_BIG, 16, 14)
  bitmap(108, 52, CORAL_SMALL, 16, 10)
  seaweed(26, 16, st.frame); seaweed(31, 11, st.frame); seaweed(98, 18, st.frame); seaweed(103, 13, st.frame)

  // bubbles
  const mouth = pet ? 17 : 13
  st.bubbles.forEach((b, i) => {
    b.y -= b.speed * (startled ? 2.0 : 1.0)
    if (b.y < 13) {
      if (b.origin === 0) { b.x = st.fishX + st.dir * mouth; b.y = bobY - 1 }
      else if (b.origin === 1) { b.x = 12; b.y = 47 }
      else if (b.origin === 2) { b.x = 114; b.y = 51 }
      else { b.x = i === 4 ? 99 : 28; b.y = 48 }
    }
    const bx = Math.trunc(b.x + Math.sin(b.y * 0.3 + b.phase) * 1.5), by = Math.trunc(b.y)
    if (b.r === 0) px(bx, by); else circle(bx, by, b.r)
  })

  // the pet
  const wag = Math.floor(st.frame / 3) % 2 === 0
  const fx = Math.trunc(st.fishX)
  if (pet) {
    const f = startled ? pet.b : wag ? pet.a : pet.b
    const x0 = fx - PW / 2, y0 = bobY - PH / 2
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++)
      if (f[y * PW + x]) px(x0 + (st.dir === 1 ? x : PW - 1 - x), y0 + y)
  } else {
    const spr = st.dir === 1 ? (wag ? FISH_R_1 : FISH_R_2) : (wag ? FISH_L_1 : FISH_L_2)
    bitmap(fx - 12, bobY - 8, spr, 24, 16)
  }
  if (isCold) {
    const hx = pet ? 17 : 13, hy = pet ? 13 : 9
    const line = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)) }
    line(fx - hx, bobY - hy, fx - hx + 3, bobY - hy - 2)
    line(fx + hx - 3, bobY - hy - 2, fx + hx, bobY - hy)
  }

  // top bar
  text(2, 1, clock)
  text(92, 1, tempF.toFixed(1).padStart(4, ' ') + 'F')
  let status = null
  if (startled) status = 'SPLASH!'
  else if (isCold) status = 'BRR!'
  else if (isWarm) status = 'TOASTY'
  else if (Math.floor(st.frame / 120) % 2 === 0) status = name
  if (status) text(64 - (status.length * 6) / 2, 1, status)
  return buf
}
