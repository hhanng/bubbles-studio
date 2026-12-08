import test from 'node:test'
import assert from 'node:assert/strict'
import { W, H, encodeSprite, decodeSprite, emptyFrame, deriveFrame2, fromAscii, flipH, cleanName } from '../src/sprite.js'
import { imageToFrame } from '../src/process.js'
import { GOLDFISH_HEX } from '../src/firmware-art.js'

test('sprite round-trips through the 384-char hex wire format', () => {
  const a = emptyFrame(); a[0] = 1; a[W * H - 1] = 1; a[5 * W + 7] = 1
  const b = deriveFrame2(a)
  const hex = encodeSprite(a, b)
  assert.equal(hex.length, 384)
  const [a2, b2] = decodeSprite(hex)
  assert.deepEqual([...a2], [...a])
  assert.deepEqual([...b2], [...b])
})

test('first pixel is the top bit of byte 0 (matches the firmware)', () => {
  const f = emptyFrame(); f[0] = 1
  assert.equal(encodeSprite(f, emptyFrame()).slice(0, 2), '80')
  const g = emptyFrame(); g[7] = 1
  assert.equal(encodeSprite(g, emptyFrame()).slice(0, 2), '01')
})

test('goldfish hex decodes and has pixels in both frames', () => {
  const [a, b] = decodeSprite(GOLDFISH_HEX)
  assert.ok(a.some(Boolean) && b.some(Boolean))
})

test('tail wag moves only the rear columns down one pixel', () => {
  const f = fromAscii(['#'.repeat(32), ...Array(23).fill('')].join('\n'))
  const g = deriveFrame2(f)
  assert.equal(g[0 * W + 0], 0)
  assert.equal(g[1 * W + 0], 1)
  assert.equal(g[0 * W + 20], 1)
})

test('flipH mirrors', () => {
  const f = emptyFrame(); f[3] = 1
  assert.equal(flipH(f)[W - 1 - 3], 1)
})

test('silhouette picture becomes a centred blob that fits the grid', () => {
  // 200x100 white image with a 120x60 black ellipse-ish rectangle
  const w = 200, h = 100, px = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 20; y < 80; y++) for (let x = 40; x < 160; x++) { const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0 }
  const f = imageToFrame(px, w, h)
  const on = f.reduce((s, v) => s + v, 0)
  assert.ok(on > 200 && on < W * H, `pixels lit: ${on}`)
  assert.equal(f[0], 0)
})

test('blank picture gives a blank frame', () => {
  const px = new Uint8ClampedArray(50 * 50 * 4).fill(255)
  assert.equal(imageToFrame(px, 50, 50).some(Boolean), false)
})

test('names are cleaned to what the OLED font can draw', () => {
  assert.equal(cleanName('mr. whiskers the third'), 'MR. WHISK')
  assert.equal(cleanName('café☕'), 'CAF')
})
