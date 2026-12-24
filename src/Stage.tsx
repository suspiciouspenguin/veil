import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  ArrowLeftRight,
  Undo2,
  Redo2,
  Check,
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Eye,
  EyeOff,
  ScanLine,
  SquareDashed,
  X,
} from 'lucide-react'
import { clamp, label, type Edits, type Rect } from './geometry'
import { render, type Picture } from './pixels'

export type Tool = 'select' | 'pan' | 'draw'
type Props = {
  picture: Picture
  edits: Edits
  busy: boolean
  compare: boolean
  tool: Tool
  hover: string
  guides: boolean
  onHover: (id: string) => void
  onToggle: (id: string) => void
  onDraw: (r: Rect) => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
  onTool: (value: Tool) => void
  onGuides: () => void
  onCloseCompare: () => void
}
type Point = { x: number; y: number }
const origin = { x: 0, y: 0 }

export function Stage({
  picture,
  edits,
  busy,
  compare,
  tool,
  hover,
  guides,
  onHover,
  onDraw,
  onToggle,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onTool,
  onGuides,
  onCloseCompare,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const original = useRef<HTMLCanvasElement>(null)
  const [zoom, setZoom] = useState(100)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [pan, setPan] = useState(origin)
  const [split, setSplit] = useState(50)
  const [draft, setDraft] = useState<Rect>()
  const drag = useRef<{ start: Point; mode: Tool; id: number } | null>(null)
  const { source } = picture
  const { width, height } = source
  useLayoutEffect(() => {
    const resize = new ResizeObserver(([{ contentRect }]) =>
      setSize({ w: contentRect.width, h: contentRect.height })
    )
    resize.observe(container.current!)
    return () => resize.disconnect()
  }, [])
  useLayoutEffect(() => {
    render(source, edits, canvas.current!)
  }, [source, edits])
  useLayoutEffect(() => {
    if (compare) {
      original.current!.getContext('2d')!.drawImage(source, 0, 0)
      changeZoom(100)
      setSplit(50)
    }
  }, [source, compare])

  const scale = (Math.min(size.w / width, size.h / height) * zoom) / 100
  const w = width * scale,
    h = height * scale
  const maxX = Math.max(0, (w - size.w) / 2),
    maxY = Math.max(0, (h - size.h) / 2)
  const px = clamp(pan.x, -maxX, maxX),
    py = clamp(pan.y, -maxY, maxY)
  function changeZoom(z: number) {
    setZoom(clamp(z, 50, 500))
    if (z <= 100) setPan(origin)
  }
  function pointer(e: PointerEvent) {
    const { left, top } = frame.current!.getBoundingClientRect()
    return {
      x: clamp(Math.round((e.clientX - left) / scale), 0, width),
      y: clamp(Math.round((e.clientY - top) / scale), 0, height),
    }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (compare || busy || drag.current || e.button !== 0) return
    if (tool === 'select' && (zoom <= 100 || (e.target as HTMLElement).closest('button'))) return
    const mode = tool === 'draw' ? 'draw' : 'pan'
    const start = mode === 'draw' ? pointer(e) : { x: e.clientX - px, y: e.clientY - py }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { start, mode, id: e.pointerId }
  }
  function updateDrag(e: PointerEvent<HTMLDivElement>, done = false) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (d.mode === 'pan') {
      setPan({
        x: clamp(e.clientX - d.start.x, -maxX, maxX),
        y: clamp(e.clientY - d.start.y, -maxY, maxY),
      })
    } else {
      const p = pointer(e),
        a = d.start
      const r = {
        x: Math.min(p.x, a.x),
        y: Math.min(p.y, a.y),
        w: Math.abs(p.x - a.x),
        h: Math.abs(p.y - a.y),
      }
      if (done) {
        setDraft(undefined)
        if (r.w * scale >= 4 && r.h * scale >= 4) onDraw(r)
      } else setDraft(r)
    }
    if (done) drag.current = null
  }
  function position(r: Rect) {
    return { left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale }
  }

  return (
    <section className={'stage ' + (busy ? 'analyzing' : '')} aria-label="Image editor">
      <div className="bounds" ref={container}>
        <div
          ref={frame}
          className={'frame ' + (compare ? 'compare' : tool) + (zoom > 100 ? ' zoom' : '')}
          style={{ width: w, height: h, transform: `translate(${px}px,${py}px)` }}
          onPointerDown={down}
          onPointerMove={(e) => updateDrag(e)}
          onPointerUp={(e) => updateDrag(e, true)}
          onPointerCancel={() => {
            drag.current = null
            setDraft(undefined)
          }}
        >
          <canvas ref={canvas} aria-label="Edited photo" />
          {compare ? (
            <>
              <canvas
                className="before"
                ref={original}
                width={width}
                height={height}
                style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
              />
              <div className="split" style={{ left: split + '%' }}>
                <span>
                  <ArrowLeftRight size={19} />
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step=".1"
                value={split}
                onChange={(e) => setSplit(+e.target.value)}
                aria-label="Compare original with edited photo"
              />
              <span className="original tag">Original</span>
              <span className="edited tag">Redacted</span>
            </>
          ) : (
            !busy && (
              <>
                {edits.masks.map((m, i) => (
                  <button
                    key={m.id}
                    className={[
                      'mask',
                      m.enabled ? 'on' : 'off',
                      hover === m.id ? 'hover' : '',
                      guides ? '' : 'invisible',
                      Math.min(m.w, m.h) * scale < 34 ? 'small' : '',
                    ].join(' ')}
                    style={position(m)}
                    aria-pressed={m.enabled}
                    aria-label={'Mask ' + label(m, edits.masks)}
                    onPointerEnter={() => onHover(m.id)}
                    onPointerLeave={() => onHover('')}
                    onFocus={() => onHover(m.id)}
                    onBlur={() => onHover('')}
                    onClick={() => onToggle(m.id)}
                  >
                    <span className="corner" />
                    <span className="number">{String(i + 1).padStart(2, '0')}</span>
                  </button>
                ))}
                {draft && <div className="drawing" style={position(draft)} />}
              </>
            )
          )}
          {busy && <div className="laser" />}
        </div>
      </div>
      {busy ? (
        <span className="floating scanning" role="status">
          <ScanLine size={17} /> Scanning on device…
        </span>
      ) : compare ? (
        <button className="floating end-compare" onClick={onCloseCompare}>
          <Check size={18} /> Done comparing
        </button>
      ) : (
        <div className="floating tools" role="toolbar" aria-label="Canvas controls">
          <button aria-label="Undo" className="mobile-only" disabled={!canUndo} onClick={onUndo}>
            <Undo2 size={17} />
          </button>
          <button aria-label="Redo" className="mobile-only" disabled={!canRedo} onClick={onRedo}>
            <Redo2 size={17} />
          </button>
          <button
            aria-label="Select"
            title="Select (V)"
            aria-pressed={tool === 'select'}
            onClick={() => onTool('select')}
          >
            <MousePointer2 size={19} />
          </button>
          <button
            aria-label="Pan"
            title="Pan when zoomed (H)"
            aria-pressed={tool === 'pan'}
            onClick={() => onTool('pan')}
          >
            <Hand size={18} />
          </button>
          <button
            className="draw-mask"
            title="Draw a mask (M)"
            aria-pressed={tool === 'draw'}
            onClick={() => onTool(tool === 'draw' ? 'select' : 'draw')}
          >
            <SquareDashed size={18} />
            Draw mask
          </button>
          <i />
          <button
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= 50}
            onClick={() => changeZoom(zoom - 25)}
          >
            <Minus size={17} />
          </button>
          <button
            className="scale"
            aria-label="Reset zoom"
            title="Reset zoom"
            onClick={() => changeZoom(100)}
          >
            {zoom}%
          </button>
          <button
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= 500}
            onClick={() => changeZoom(zoom + 25)}
          >
            <Plus size={17} />
          </button>
          <i />
          <button
            title={guides ? 'Hide guides (G)' : 'Show guides (G)'}
            aria-label="Toggle guides"
            onClick={onGuides}
          >
            {guides ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
          <button
            title="Fit to view"
            className="fit"
            aria-label="Fit to view"
            onClick={() => changeZoom(100)}
          >
            <Maximize size={17} />
          </button>
        </div>
      )}
      {tool === 'draw' && !compare && !busy && (
        <button className="draw-hint" onClick={() => onTool('select')}>
          Drag to cover an area <X size={14} />
        </button>
      )}
    </section>
  )
}
