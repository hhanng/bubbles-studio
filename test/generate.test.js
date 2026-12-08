import test from 'node:test'
import assert from 'node:assert/strict'

function fakeRes() {
  const r = { code: 200, headers: {}, body: null }
  r.setHeader = (k, v) => { r.headers[k] = v }
  r.status = (c) => { r.code = c; return r }
  r.json = (b) => { r.body = b; return r }
  r.end = () => r
  return r
}

test('generate: rejects other origins, GET, short prompts; returns a data URL on success', async () => {
  process.env.GEMINI_API_KEY = 'test-key'
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } }] }) }
  }
  const { default: handler } = await import('../api/generate.js')

  let r = fakeRes(); await handler({ method: 'GET', headers: {} }, r); assert.equal(r.code, 405)
  r = fakeRes(); await handler({ method: 'POST', headers: { origin: 'https://evil.example' }, body: { prompt: 'cat' } }, r); assert.equal(r.code, 403)
  r = fakeRes(); await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, r); assert.equal(r.code, 400)

  r = fakeRes(); await handler({ method: 'POST', headers: { origin: 'https://hhanng.github.io', 'x-forwarded-for': '1.2.3.4' }, body: { prompt: 'a sleepy <b>orange</b> cat' } }, r)
  assert.equal(r.code, 200)
  assert.equal(r.body.image, 'data:image/png;base64,AAAA')
  assert.equal(r.headers['Access-Control-Allow-Origin'], 'https://hhanng.github.io')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'test-key')   // key goes to Google only
  assert.ok(!JSON.parse(calls[0].init.body).contents[0].parts[0].text.includes('<b>'))
})

test('generate: rate limit kicks in after 6 pictures from one address', async () => {
  process.env.GEMINI_API_KEY = 'test-key'
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: 'AA' } }] } }] }) })
  const { default: handler } = await import('../api/generate.js')
  const codes = []
  for (let i = 0; i < 8; i++) { const r = fakeRes(); await handler({ method: 'POST', headers: { 'x-forwarded-for': '9.9.9.9' }, body: { prompt: 'a turtle' } }, r); codes.push(r.code) }
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 200, 429, 429])
})
