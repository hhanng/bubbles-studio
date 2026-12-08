// A sprite is two 32x24 one-bit frames (facing right). On the wire and in the
// ESP32's flash it is 192 bytes: frame A then frame B, 4 bytes per row, MSB first.
export const W = 32
export const H = 24
export const FRAME_BYTES = (W / 8) * H // 96

export const emptyFrame = () => new Uint8Array(W * H)
export const cloneFrame = (f) => Uint8Array.from(f)
export const isBlank = (f) => f.every((v) => !v)

export function packFrame(frame) {
  const out = new Uint8Array(FRAME_BYTES)
  for (let y = 0; y < H; y++)
    for (let bx = 0; bx < W / 8; bx++) {
      let v = 0
      for (let k = 0; k < 8; k++) v = (v << 1) | (frame[y * W + bx * 8 + k] ? 1 : 0)
      out[y * (W / 8) + bx] = v
    }
  return out
}

export function unpackFrame(bytes) {
  const f = emptyFrame()
  for (let y = 0; y < H; y++)
    for (let bx = 0; bx < W / 8; bx++) {
      const v = bytes[y * (W / 8) + bx]
      for (let k = 0; k < 8; k++) f[y * W + bx * 8 + k] = (v >> (7 - k)) & 1
    }
  return f
}

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** 384 lowercase hex characters, exactly what the database and the firmware expect. */
export function encodeSprite(frameA, frameB) {
  return hex(packFrame(frameA)) + hex(packFrame(frameB))
}

export function decodeSprite(h) {
  if (!/^[0-9a-f]{384}$/i.test(h)) throw new Error('bad sprite')
  const bytes = Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16))
  return [unpackFrame(bytes.slice(0, FRAME_BYTES)), unpackFrame(bytes.slice(FRAME_BYTES))]
}

/** Second animation frame: the rear third of the body drops one pixel (tail wag). */
export function deriveFrame2(f1, rearCols = 10) {
  const out = emptyFrame()
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!f1[y * W + x]) continue
      const ny = x < rearCols ? y + 1 : y
      if (ny < H) out[ny * W + x] = 1
    }
  return out
}

export function flipH(f) {
  const out = emptyFrame()
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + (W - 1 - x)] = f[y * W + x]
  return out
}

export function shift(f, dx, dy) {
  const out = emptyFrame()
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = x + dx, ny = y + dy
      if (f[y * W + x] && nx >= 0 && nx < W && ny >= 0 && ny < H) out[ny * W + nx] = 1
    }
  return out
}

export const invert = (f) => Uint8Array.from(f, (v) => (v ? 0 : 1))

/** Draw a pet in text: 24 lines of 32 characters, '#' = lit pixel. */
export function fromAscii(text) {
  const f = emptyFrame()
  text.split('\n').filter((l) => l.length).slice(0, H).forEach((line, y) => {
    for (let x = 0; x < W && x < line.length; x++) if (line[x] === '#') f[y * W + x] = 1
  })
  return f
}

export function toAscii(f) {
  let s = ''
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) s += f[y * W + x] ? '#' : '.'
    s += '\n'
  }
  return s
}

/** Names fit the OLED font: A-Z, 0-9, space - . ! and at most 9 characters (a longer one would run into the temperature). */
export const cleanName = (s) => s.toUpperCase().replace(/[^A-Z0-9 .!-]/g, '').slice(0, 9)
