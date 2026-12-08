import { useEffect, useRef } from 'react'
import { W, H } from './sprite.js'

const CELL = 20

/** 32x24 pixel editor. Drag to draw or erase; `ghost` shows the other frame faintly underneath. */
export default function Grid({ frame, ghost, tool, onStroke, onCommit }) {
  const ref = useRef(null)
  const drawing = useRef(null)
  const live = useRef(frame)
  live.current = frame

  useEffect(() => {
    const c = ref.current.getContext('2d')
    c.fillStyle = '#071526'; c.fillRect(0, 0, W * CELL, H * CELL)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (ghost && ghost[i] && !frame[i]) { c.fillStyle = 'rgba(120,200,255,0.18)'; c.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2) }
      else if (frame[i]) { c.fillStyle = '#bfe8ff'; c.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2) }
      else { c.fillStyle = '#0d2038'; c.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2) }
    }
  }, [frame, ghost])

  const cell = (e) => {
    const r = ref.current.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * W), y = Math.floor(((e.clientY - r.top) / r.height) * H)
    return x >= 0 && y >= 0 && x < W && y < H ? [x, y] : null
  }
  const paint = (e) => {
    const p = cell(e)
    if (!p) return
    const i = p[1] * W + p[0]
    if (live.current[i] === drawing.current) return
    onStroke(i, drawing.current)
  }
  return (
    <canvas
      ref={ref}
      width={W * CELL}
      height={H * CELL}
      className="grid"
      onPointerDown={(e) => {
        const p = cell(e); if (!p) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drawing.current = tool === 'erase' ? 0 : 1
        onCommit()      // snapshot for undo before the stroke
        paint(e)
      }}
      onPointerMove={(e) => drawing.current !== null && paint(e)}
      onPointerUp={() => (drawing.current = null)}
      onPointerCancel={() => (drawing.current = null)}
      aria-label="Pixel editor, 32 by 24"
    />
  )
}
