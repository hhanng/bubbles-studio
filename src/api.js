import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js'
import { encodeSprite, emptyFrame } from './sprite.js'

async function rpc(fn, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Server said ${res.status}`)
  return res.json()
}

/** Send a pet to the device with this pairing code. Resolves with the new revision number. */
export function sendPet(code, name, frameA, frameB) {
  return rpc('bubbles_set_pet', { p_code: code, p_name: name, p_sprite: encodeSprite(frameA, frameB) })
}

/** An all-empty sprite tells the firmware to bring the goldfish back. */
export const sendGoldfish = (code) => sendPet(code, 'BUBBLES', emptyFrame(), emptyFrame())

/** Which revision does the server hold for this code? (0 = nothing sent yet) */
export async function currentRev(code) {
  const r = await rpc('bubbles_get_pet', { p_code: code, p_have: -1 })
  return r.rev || 0
}

export const validCode = (c) => /^[A-Za-z0-9-]{12,40}$/.test(c)
