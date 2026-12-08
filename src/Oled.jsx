import { useEffect, useRef } from 'react'
import { newState, renderFrame, SW, SH } from './scene.js'

const ON = [191, 232, 255], OFF = [6, 9, 18]

/** Live preview of the 1.3" OLED. Tap it to startle the pet, like the tilt sensor does. */
export default function Oled({ pet, name, mood }) {
  const canvas = useRef(null)
  const state = useRef(newState())
  const props = useRef({})
  props.current = { pet, name, mood }

  useEffect(() => {
    const ctx = canvas.current.getContext('2d')
    const img = ctx.createImageData(SW, SH)
    const id = setInterval(() => {
      const { pet, name, mood } = props.current
      const d = new Date()
      const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      const tempF = mood === 'cold' ? 64.3 : mood === 'warm' ? 86.1 : 72.4
      const buf = renderFrame(state.current, { pet, name, clock, tempF, mood })
      for (let i = 0; i < buf.length; i++) {
        const c = buf[i] ? ON : OFF
        img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
    }, 45) // same pace as the firmware loop
    return () => clearInterval(id)
  }, [])

  return (
    <canvas
      ref={canvas}
      width={SW}
      height={SH}
      className="oled"
      title="Tap to startle"
      onPointerDown={() => (state.current.shake = 25)}
      aria-label="Preview of the Bubbles screen"
    />
  )
}
