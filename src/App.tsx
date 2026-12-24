import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpFromLine,
  Check,
  ChevronDown,
  CircleHelp,
  Columns2,
  Download,
  ImageIcon,
  Keyboard,
  LoaderCircle,
  LockKeyhole,
  Redo2,
  ShieldCheck,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import { GroupRoom, GroupGuide, GroupLoading } from './GroupRoom'
import { UsersRound, ScanFace } from 'lucide-react'
import { asMask, type Edits, type Mask } from './geometry'
import { readPicture, fileSize, type Picture } from './pixels'
import { scan } from './scan'
import { Stage, type Tool } from './Stage'
import { Inspector } from './Inspector'
import { ExportReview, Guide } from './Dialogs'

const empty: Edits = { masks: [], strength: 75, style: 'Pixelate' }
type History = { past: Edits[]; now: Edits; future: Edits[]; group?: string }
type Modal = 'export' | 'guide' | 'keys' | null
const samples = ['street-friends.jpg', 'event-pass.png']
const accept = 'image/png,image/jpeg,image/webp'
const fresh = (now: Edits) => ({ past: [], now, future: [] })

function App() {
  const [group, setGroup] = useState(location.hash !== '#editor')
  const [regions, setRegions] = useState<Mask[]>([])
  function switchMode(next: boolean) {
    setGroup(next)
    setCompare(false)
    setTool('select')
    setMenu(false)
    window.history.replaceState(null, '', location.pathname + location.search + (next ? '' : '#editor'))
  }
  const [picture, setPicture] = useState<Picture>()
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState<string[]>([])
  const [error, setError] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [drag, setDrag] = useState(false)
  const [menu, setMenu] = useState(false)
  const [hover, setHover] = useState('')
  const [tool, setTool] = useState<Tool>('select')
  const [guides, setGuides] = useState(true)
  const [compare, setCompare] = useState(false)
  const [history, setHistory] = useState<History>(fresh(empty))
  const { past, now, future } = history
  const upload = useRef<HTMLInputElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const generation = useRef(0)
  // Only replace the current session after a new image has actually opened.
  // A corrupt file must not clear the photographer's choices or manual covers.
  const [session, setSession] = useState(0)

  function edit(next: Edits, group?: string) {
    if (busy) return
    setHistory((h) => ({
      now: next,
      past: group && h.group === group ? h.past : [...h.past.slice(-49), h.now],
      future: [],
      group,
    }))
  }
  function undo() {
    if (past.length) setHistory({ past: past.slice(0, -1), now: past.at(-1)!, future: [now, ...future] })
  }
  function redo() {
    if (future.length) setHistory({ past: [...past, now], now: future[0], future: future.slice(1) })
  }
  function toggle(id: string) {
    edit({ ...now, masks: now.masks.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m)) })
  }
  async function open(file: File | string | Picture) {
    const request = ++generation.current
    setBusy(true)
    setMenu(false)
    setCompare(false)
    setError('')
    try {
      let image: Picture
      if (typeof file === 'string') {
        const response = await fetch('./samples/' + file)
        if (!response.ok) throw new Error('Couldn’t open the sample. Choose an image from your device.')
        image = await readPicture(await response.blob(), file, true)
      } else {
        image = file instanceof File ? await readPicture(file, file.name, false) : file
      }
      if (request !== generation.current) return
      const result = await scan(image.source)
      if (request !== generation.current) return
      if (typeof file === 'string' && file === samples[1]) switchMode(false)
      setPicture(image)
      setSession(request)
      setTool('select')
      setGuides(true)
      setHover('')
      const detected = result.hits.map(asMask)
      setRegions(detected)
      setHistory(
        fresh({
          ...empty,
          masks: detected,
          style: result.hits.some((h) => h.kind !== 'Face') ? 'Solid' : 'Pixelate',
        })
      )
      setFailed(result.failed)
    } catch (e) {
      if (request === generation.current)
        setError(e instanceof Error ? e.message : 'Could not read this image.')
    } finally {
      if (request === generation.current) setBusy(false)
    }
  }
  useEffect(() => {
    void open(samples[0])
  }, [])
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!popup.current?.contains(e.target as Node)) setMenu(false)
    }
    function paste(e: ClipboardEvent) {
      const file = e.clipboardData?.files[0]
      if (file && !modal && !document.querySelector('dialog[open]')) void open(file)
    }
    function keys(e: KeyboardEvent) {
      if (modal || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if (key === 'escape') {
        setMenu(false)
        setTool('select')
        setCompare(false)
      }
      if (busy || !picture || group || e.altKey) return
      if (e.ctrlKey || e.metaKey) {
        if (key === 'z') {
          e.preventDefault()
          if (e.shiftKey) redo()
          else undo()
        }
        if (key === 'y') {
          e.preventDefault()
          redo()
        }
        return
      }
      if (key === 'c') setCompare(!compare)
      if (key === 'g') setGuides(!guides)
      if (key === '?') setModal('keys')
      if (key === 'v' || key === 'm' || key === 'h') {
        setTool(key === 'v' ? 'select' : key === 'm' ? 'draw' : 'pan')
        setCompare(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('paste', paste)
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('paste', paste)
      document.removeEventListener('keydown', keys)
    }
  })
  const choose = () => {
    setMenu(false)
    upload.current?.click()
  }
  const fileInfo = (
    <div className="file">
      <div className="file-icon">
        <ImageIcon size={21} />
      </div>
      <div className="file-info">
        <div className="title-line">
          <h1 title={picture?.name}>{picture?.name ?? 'Image editor'}</h1>
          <div className="sample-menu" ref={popup}>
            <button
              className="sample"
              onClick={() => setMenu(!menu)}
              aria-expanded={menu}
              aria-label="Sample images"
            >
              {picture?.sample ? 'Sample' : 'Samples'}
              <ChevronDown size={13} />
            </button>
            {menu && (
              <div className="popup">
                <h3>Try a sample</h3>
                {samples.map((name, i) => (
                  <button key={name} onClick={() => void open(name)}>
                    <img src={'./samples/' + name} alt="" />
                    <span>
                      {i === 0 ? 'Street friends' : 'Event pass'}
                      <small>{i === 0 ? 'Faces and location' : 'Text and QR code'}</small>
                    </span>
                    {picture?.sample && picture.name === name && <Check size={16} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {picture && (
          <div className="file-details">
            {picture.source.width} × {picture.source.height} px <span>·</span> {fileSize(picture.bytes)}{' '}
            {picture.scaled && ' · Resized'}
          </div>
        )}
      </div>
    </div>
  )
  const unavailable = !picture || busy
  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault()
        if (!modal && !document.querySelector('dialog[open]')) setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (!modal && !document.querySelector('dialog[open]') && e.dataTransfer.files[0])
          void open(e.dataTransfer.files[0])
      }}
    >
      <header>
        <div className="shell nav">
          <div className="brand">
            <img src="./veil.svg" alt="" width="36" height="36" />
            Veil
          </div>
          <nav className="modes" aria-label="Workspace">
            <button aria-pressed={group} onClick={() => switchMode(true)}>
              <UsersRound size={17} />
              Group photo
            </button>
            <button aria-pressed={!group} onClick={() => switchMode(false)}>
              <ScanFace size={17} />
              Redact
            </button>
          </nav>
          <div className="nav-actions">
            <span className="local">
              <ShieldCheck size={16} />
              On-device only
            </span>
            <i />
            <button className="how" onClick={() => setModal('guide')} aria-label="How it works">
              <CircleHelp size={17} />
              <span>How it works</span>
            </button>
            <button className="btn upload" onClick={choose}>
              <Upload size={17} />
              Upload image
            </button>
          </div>
        </div>
      </header>
      <input
        hidden
        type="file"
        accept={accept}
        ref={upload}
        aria-label="Choose image"
        onChange={(e) => {
          if (e.target.files?.[0]) void open(e.target.files[0])
          e.target.value = ''
        }}
      />
      <main className="shell">
        {picture && (
          <div hidden={!group || busy}>
            <GroupRoom
              key={session}
              picture={picture}
              file={group && !busy ? fileInfo : null}
              initial={regions}
              failed={failed}
              onRetry={() => void open(picture)}
              editor={() => switchMode(false)}
            />
          </div>
        )}
        {group && busy && <GroupLoading file={fileInfo} />}
        {(!group || (!picture && !busy)) && (
          <>
            <div className="file-bar">
              {fileInfo}
              <div className="actions">
                <button
                  className="icon"
                  aria-label="Undo"
                  title="Undo"
                  onClick={undo}
                  disabled={busy || !past.length}
                >
                  <Undo2 size={19} />
                </button>
                <button
                  className="icon"
                  aria-label="Redo"
                  title="Redo"
                  onClick={redo}
                  disabled={busy || !future.length}
                >
                  <Redo2 size={19} />
                </button>
                <i />
                <button
                  className="btn compare-btn"
                  disabled={unavailable}
                  aria-pressed={compare}
                  aria-label="Compare"
                  onClick={() => setCompare(!compare)}
                >
                  <Columns2 size={17} />
                  <span>Compare</span>
                </button>
                <button
                  className="btn primary"
                  aria-label="Export image"
                  disabled={unavailable}
                  onClick={() => setModal('export')}
                >
                  <Download size={17} />
                  <span>
                    Export<span className="word"> image</span>
                  </span>
                </button>
              </div>
            </div>
            {picture ? (
              <div className="workspace">
                <Stage
                  key={session}
                  picture={picture}
                  edits={now}
                  busy={busy}
                  compare={compare}
                  tool={tool}
                  hover={hover}
                  guides={guides}
                  onHover={setHover}
                  onToggle={toggle}
                  onTool={setTool}
                  onGuides={() => setGuides(!guides)}
                  onCloseCompare={() => setCompare(false)}
                  onUndo={undo}
                  onRedo={redo}
                  canUndo={!!past.length}
                  canRedo={!!future.length}
                  onDraw={(r) => {
                    edit({ ...now, masks: [...now.masks, asMask({ ...r, kind: 'Manual' })] })
                    setTool('select')
                    setGuides(true)
                  }}
                />
                <Inspector
                  key={picture.name}
                  picture={picture}
                  edits={now}
                  busy={busy}
                  hover={hover}
                  failed={failed}
                  onEdit={edit}
                  onHover={setHover}
                  onToggle={toggle}
                  onDraw={() => {
                    setTool('draw')
                    setCompare(false)
                  }}
                  onRetry={() => void open(picture)}
                />
              </div>
            ) : (
              <div className="loading">
                {busy ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <button className="btn" onClick={choose}>
                    Open an image
                  </button>
                )}
              </div>
            )}
          </>
        )}
        <footer>
          <span>
            <LockKeyhole size={14} />
            Your images never leave this device.
          </span>
          {group ? (
            <span className="private-note">Choices stay in this tab.</span>
          ) : (
            <button onClick={() => setModal('keys')}>
              <Keyboard size={17} /> Keyboard shortcuts
            </button>
          )}
        </footer>
      </main>
      {modal === 'export' && picture && (
        <ExportReview
          picture={picture}
          edits={now}
          failed={failed}
          onEdit={edit}
          onClose={() => setModal(null)}
        />
      )}
      {(modal === 'guide' || modal === 'keys') &&
        (group ? (
          <GroupGuide close={() => setModal(null)} />
        ) : (
          <Guide shortcuts={modal === 'keys'} onClose={() => setModal(null)} />
        ))}
      {drag && (
        <div className="drop">
          <ArrowUpFromLine />
          Drop an image to redact
        </div>
      )}
      {error && (
        <div className="toast" role="alert">
          {error}
          <button aria-label="Dismiss" onClick={() => setError('')}>
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  )
}

export default App
