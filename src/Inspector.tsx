import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  LockKeyhole,
  MapPinOff,
  ScanFace,
  Trash2,
  TriangleAlert,
  FileMinus2,
  LoaderCircle,
} from 'lucide-react'
import { label, type Mask, type Style, type Edits } from './geometry'
import type { Picture } from './pixels'

export function Thumbnail({ source, region }: { source: HTMLCanvasElement; region: Mask }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const { x, y, w, h } = region
    const d = Math.max(w, h) * (region.kind === 'Face' ? 1.38 : 1.1)
    ctx.fillStyle = '#eff0f6'
    ctx.fillRect(0, 0, 96, 96)
    ctx.drawImage(source, x + (w - d) / 2, y + (h - d) / 2, d, d, 0, 0, 96, 96)
  }, [source, region])
  return <canvas aria-hidden="true" width={96} height={96} ref={canvas} />
}

const tiles = ['4', '3', '6', '1', '2', '5', '2', '3', '6', '4', '1', '4', '4', '2', '5', '3']
function Swatch({ value }: { value: Style }) {
  return (
    <span className={'swatch ' + value.toLowerCase()} aria-hidden="true">
      {value === 'Pixelate' && tiles.map((v, i) => <i key={i} style={{ opacity: 0.16 * Number(v) }} />)}
    </span>
  )
}

type Props = {
  picture: Picture
  edits: Edits
  busy: boolean
  hover: string
  failed: string[]
  onHover: (id: string) => void
  onToggle: (id: string) => void
  onEdit: (edits: Edits, group?: string) => void
  onDraw: () => void
  onRetry: () => void
}
const styles: Style[] = ['Pixelate', 'Blur', 'Solid']

export function Inspector({
  picture,
  edits,
  busy,
  hover,
  failed,
  onEdit,
  onToggle,
  onHover,
  onDraw,
  onRetry,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const { masks, style, strength } = edits
  const masked = masks.filter((m) => m.enabled).length
  const all = masked === masks.length
  const gps = picture.metadata === 'GPS found'
  return (
    <aside className="inspector" aria-label="Privacy settings">
      <div className="detections">
        <div className="section-title">
          <h2>
            <ScanFace size={21} />
            Detections{!busy && <span className="count">{masks.length}</span>}
          </h2>
          {masks.length > 0 && (
            <button
              className="link"
              onClick={() => onEdit({ ...edits, masks: masks.map((m) => ({ ...m, enabled: !all })) })}
            >
              {all ? 'Unmask all' : 'Mask all'}
            </button>
          )}
        </div>
        {failed.length > 0 && (
          <p className="inline-warning">
            <TriangleAlert size={16} /> Couldn’t scan {failed.join(', ')}.{' '}
            <button className="link" onClick={onRetry}>
              Retry
            </button>
          </p>
        )}
        {busy ? (
          <div className="scan-empty">
            <LoaderCircle className="spin" />
            <p>Checking faces, text and codes…</p>
          </div>
        ) : !masks.length ? (
          <div className="scan-empty">
            <ScanFace size={28} />
            <b>No regions found</b>
            <p>Check the image for anything missed.</p>
            <button className="link" onClick={onDraw}>
              Draw a mask
            </button>
          </div>
        ) : (
          <div className="mask-list">
            {masks.map((m, i) => (
              <div
                key={m.id}
                className={'mask-row ' + (hover === m.id ? 'active' : '')}
                onPointerEnter={() => onHover(m.id)}
                onPointerLeave={() => onHover('')}
                onFocus={() => onHover(m.id)}
                onBlur={() => onHover('')}
              >
                <button
                  className="identity"
                  onClick={() => onToggle(m.id)}
                  aria-label={'Toggle ' + label(m, masks)}
                >
                  <Thumbnail source={picture.source} region={m} />
                  <span>
                    <b>
                      {m.kind === 'Face'
                        ? label(m, masks)
                        : m.kind === 'Manual'
                          ? 'Custom mask'
                          : m.kind}{' '}
                      {m.kind !== 'Face' && <em>#{String(i + 1).padStart(2, '0')}</em>}
                    </b>
                    <small>
                      {!m.enabled
                        ? 'Visible'
                        : m.score != null
                          ? Math.round(100 * m.score) + '% confidence'
                          : m.kind === 'Manual'
                            ? 'Drawn by you'
                            : 'Code detected'}
                    </small>
                  </span>
                </button>
                {m.kind === 'Manual' && (
                  <button
                    className="delete"
                    aria-label={'Delete ' + label(m, masks)}
                    onClick={() => onEdit({ ...edits, masks: masks.filter((r) => r.id !== m.id) })}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                <button
                  role="switch"
                  aria-label={label(m, masks)}
                  aria-checked={m.enabled}
                  onClick={() => onToggle(m.id)}
                  className="switch"
                >
                  <i />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="appearance">
        <h2>Mask style</h2>
        <div className="styles">
          {styles.map((value) => (
            <button
              aria-pressed={style === value}
              key={value}
              onClick={() => onEdit({ ...edits, style: value })}
            >
              <Swatch value={value} />
              {value}
            </button>
          ))}
        </div>
        {style !== 'Solid' ? (
          <label className="strength">
            <span>
              Strength <output>{strength}%</output>
            </span>
            <input
              type="range"
              aria-label="Mask strength"
              min="1"
              max="100"
              value={strength}
              style={{
                background: `linear-gradient(to right,var(--accent) ${strength}%,#e6e6ed ${strength}%)`,
              }}
              onChange={(e) => onEdit({ ...edits, strength: +e.target.value }, 'slider')}
            />
          </label>
        ) : (
          <p className="solid-info">
            <LockKeyhole size={16} /> Solid masks replace the selected pixels with an opaque color.
          </p>
        )}
      </div>
      <div className="meta-wrap">
        <button className="metadata" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <span className="meta-icon">{gps ? <MapPinOff size={19} /> : <FileMinus2 size={19} />}</span>
          <span>
            <b>{gps ? 'Location data detected' : 'Image metadata'}</b>
            <small>Removed on export</small>
          </span>
          <ChevronDown size={16} />
        </button>
        {expanded && (
          <p className="details">
            {picture.sample && gps ? 'This sample has a fictional GPS tag. ' : ''}Veil creates a new file
            from the edited pixels, leaving out original EXIF, GPS and camera details. Visible landmarks
            may still give away a location.
          </p>
        )}
      </div>
    </aside>
  )
}
