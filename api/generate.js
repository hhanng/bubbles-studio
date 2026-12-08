// Vercel serverless function: text prompt -> black side-view silhouette (PNG data URL).
// The Gemini key lives only in this function's environment (GEMINI_API_KEY), never in the browser.
// Optional: GEMINI_IMAGE_MODEL (default below), ALLOWED_ORIGINS (comma separated).

const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image'
const ORIGINS = (process.env.ALLOWED_ORIGINS ||
  'https://hhanng.github.io,https://vuhanhan.com,http://localhost:5173,http://localhost:8765').split(',')

// Best-effort limit per warm instance: 6 pictures per IP per 10 minutes.
const hits = new Map()
function limited(ip) {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000)
  if (recent.length >= 6) { hits.set(ip, recent); return true }
  recent.push(now); hits.set(ip, recent)
  return false
}

export default async function handler(req, res) {
  const origin = req.headers.origin
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  if (origin && !ORIGINS.includes(origin)) return res.status(403).json({ error: 'origin not allowed' })
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: 'not configured' })

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'
  if (limited(ip)) return res.status(429).json({ error: 'too many requests' })

  const subject = String((req.body && req.body.prompt) || '').replace(/[^\p{L}\p{N} ,.'-]/gu, ' ').trim().slice(0, 80)
  if (subject.length < 2) return res.status(400).json({ error: 'describe a pet' })

  const prompt =
    `A solid black silhouette of ${subject}, seen exactly from the side, facing right, ` +
    `whole body visible with the tail, on a plain pure white background. ` +
    `Simple, bold, cute chunky shape like a pixel-art sprite. No text, no shading, no outline, no ground, no other objects.`

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['IMAGE'] },
      }),
    })
    if (!r.ok) return res.status(502).json({ error: `model said ${r.status}` })
    const data = await r.json()
    const part = (data.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data)
    const inline = part && (part.inlineData || part.inline_data)
    if (!inline) return res.status(502).json({ error: 'no picture came back' })
    return res.status(200).json({ image: `data:${inline.mimeType || inline.mime_type || 'image/png'};base64,${inline.data}` })
  } catch (e) {
    return res.status(502).json({ error: 'generator unreachable' })
  }
}
