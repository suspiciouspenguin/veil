import { useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Earth,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  MessagesSquare,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Smile,
  Square,
  SquareDashed,
  UsersRound,
  X,
} from 'lucide-react'
import { asMask, clamp, type Mask, type Rect } from './geometry'
import type { Picture } from './pixels'
import { Thumbnail } from './Inspector'
import { Ask, indexName } from './Ask'
import { Dialog } from './Dialogs'
import { GroupExport } from './GroupExport'
import { groupImage } from './groupPixels'
import { canShow, type Answer, type Answers, type Audience, type Cover } from './permission'

const labels = {
  both: 'Both versions',
  none: 'Keep covered',
  chat: 'Group chat only',
  pending: 'No answer yet',
}
const icons = { both: Earth, chat: MessagesSquare, none: EyeOff, pending: LockKeyhole }
type GroupProps = {
  picture: Picture
  initial: Mask[]
  failed: string[]
  file: ReactNode
  onRetry: () => void
  editor: () => void
}
type Mode = 'ask' | 'reset' | 'export' | 'guide' | null

export function GroupGuide({ close }: { close: () => void }) {
  return (
    <Dialog title="One photo, two audiences" onClose={close}>
      <div className="help">
        <div>
          <UsersRound />
          <section>
            <b>Start with permission</b>
            <p>
              Make sure everyone is comfortable being photographed. Veil detects face locations on this
              device. It doesn’t identify people. Only the built-in sample starts with illustrative
              choices.
            </p>
          </section>
        </div>
        <div>
          <Smile />
          <section>
            <b>Let everyone decide</b>
            <p>
              Tap a person. Pass them this screen or show the QR code in person. The photographer can see
              and change responses. This is a record for this session, not proof of who answered.
            </p>
          </section>
        </div>
        <div>
          <SquareDashed />
          <section>
            <b>Review what’s visible</b>
            <p>
              Switch between the group chat and public previews. Missing answers stay covered. Draw over
              extra faces, names or landmarks. Text and codes found by the scan stay hidden in both
              copies.
            </p>
          </section>
        </div>
        <div>
          <ShieldCheck />
          <section>
            <b>Check before sharing</b>
            <p>
              Veil checks every hidden box against a cover rendered without the photo. It scans each PNG
              again. AI can miss details. Share the right file with the right people. Changes here cannot
              recall a downloaded copy.
            </p>
          </section>
        </div>
        <button className="btn primary" onClick={close}>
          Got it
        </button>
      </div>
    </Dialog>
  )
}

function seedAnswers(people: Mask[], demo: boolean): Answers {
  if (!demo) return {}
  const example: Answer[] = ['chat', 'both', 'none']
  return Object.fromEntries(people.map((person, i) => [person.id, example[i] ?? 'pending']))
}

const position = (r: Rect, source: HTMLCanvasElement) => ({
  left: (r.x / source.width) * 100 + '%',
  top: (r.y / source.height) * 100 + '%',
  width: (r.w / source.width) * 100 + '%',
  height: (r.h / source.height) * 100 + '%',
})

export function GroupRoom({ picture, initial, failed, file, onRetry, editor }: GroupProps) {
  const { source } = picture
  const people = initial.filter((m) => m.kind === 'Face')
  const demo = picture.sample && picture.name === 'street-friends.jpg'
  const [example, setExample] = useState(demo)
  const [answers, setAnswers] = useState(() => seedAnswers(people, demo))
  const [style, setStyle] = useState<Cover>('Stickers')
  const [audience, setAudience] = useState<Audience>('public')
  const [modal, setModal] = useState<Mode>(null)
  const [index, setIndex] = useState(0)
  const [hover, setHover] = useState(-1)
  const [manual, setManual] = useState<Mask[]>([])
  const [draw, setDraw] = useState(false)
  const [draft, setDraft] = useState<Rect>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const origin = useRef<{ x: number; y: number; id: number } | null>(null)
  const pending = people.filter((m) => !answers[m.id] || answers[m.id] === 'pending')
  const visible = people.filter((m) => canShow(m, answers, audience)).length
  const [size, setSize] = useState({ width: 0, height: 0 })
  const box = useRef<HTMLDivElement>(null)
  const scale = Math.min(size.width / source.width, size.height / source.height)
  const total = people.length
  const fixed = initial.length - total
  const [exportMasks, setExportMasks] = useState<Mask[]>([])

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([{ contentRect: r }]) =>
      setSize({ width: r.width, height: r.height })
    )
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    groupImage(source, [...initial, ...manual], answers, audience, style, canvas.current!)
  }, [source, initial, manual, answers, audience, style])
  function ask(i: number) {
    setIndex(i)
    setDraw(false)
    setHover(-1)
    setModal('ask')
  }
  function close() {
    setModal(null)
  }
  function answer(a: Answer) {
    // Changing an illustrative response should never convert the other
    // sample answers into actual replies.
    setAnswers({ ...(example ? {} : answers), [people[index].id]: a })
    setExample(false)
    close()
  }
  function point(e: PointerEvent) {
    const r = canvas.current!.getBoundingClientRect()
    return {
      x: clamp(Math.round(((e.clientX - r.left) * source.width) / r.width), 0, source.width),
      y: clamp(Math.round(((e.clientY - r.top) * source.height) / r.height), 0, source.height),
    }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!draw || origin.current || e.button !== 0) return
    origin.current = { ...point(e), id: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function drag(e: PointerEvent, done = false) {
    const o = origin.current
    if (!o || o.id !== e.pointerId) return
    const p = point(e)
    const rect = {
      x: Math.min(o.x, p.x),
      y: Math.min(o.y, p.y),
      w: Math.abs(p.x - o.x),
      h: Math.abs(p.y - o.y),
    }
    if (done) {
      if (rect.w * scale >= 3 && rect.h * scale >= 3) {
        setManual([...manual, asMask({ ...rect, kind: 'Manual' })])
        setDraw(false)
      }
      setDraft(undefined)
      origin.current = null
    } else setDraft(rect)
  }

  return (
    <>
      <div className="file-bar">
        {file}
        <div className="actions group-actions">
          <button
            className="btn extra"
            aria-label="Draw cover"
            aria-pressed={draw}
            onClick={() => setDraw(!draw)}
          >
            <SquareDashed size={17} />
            <span>Draw cover</span>
          </button>
          <button
            className="btn primary"
            disabled={!!failed.length}
            aria-label="Check and export"
            onClick={() => {
              setDraw(false)
              setExportMasks([...initial, ...manual])
              setModal('export')
            }}
          >
            <ScanLine size={18} />
            <span>
              <span className="word">Check &amp; </span>Export
            </span>
          </button>
        </div>
      </div>
      <div className="workspace group-room">
        <section className="stage" aria-label="Audience preview">
          <div className="bounds" ref={box}>
            <div
              className={'frame group-frame ' + (draw ? 'draw' : '')}
              style={{ width: source.width * scale, height: source.height * scale }}
              onPointerDown={down}
              onPointerMove={(e) => drag(e)}
              onPointerUp={(e) => drag(e, true)}
              onPointerCancel={() => {
                origin.current = null
                setDraft(undefined)
              }}
            >
              <canvas
                ref={canvas}
                aria-label={audience === 'chat' ? 'Group chat preview' : 'Public post preview'}
              />
              {!draw &&
                people.map((person, i) => (
                  <button
                    className={'person-target ' + (hover === i ? 'hot' : '')}
                    style={position(person, source)}
                    key={person.id}
                    aria-label={'Ask ' + indexName(i)}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(-1)}
                    onClick={() => ask(i)}
                  >
                    <span>{indexName(i)}</span>
                  </button>
                ))}
              {draft && <div className="drawing" style={position(draft, source)} />}
            </div>
          </div>
          {draw && (
            <button className="draw-hint" onClick={() => setDraw(false)}>
              Drag to cover in both copies <X size={15} />
            </button>
          )}
          {manual.length > 0 && !draw && (
            <button className="undo-extra" onClick={() => setManual(manual.slice(0, -1))}>
              <RotateCcw size={14} />
              Undo cover ({manual.length})
            </button>
          )}
          <div className="floating audience" aria-label="Audience">
            <button aria-pressed={audience === 'chat'} onClick={() => setAudience('chat')}>
              <MessagesSquare size={17} />
              Group chat
            </button>
            <button aria-pressed={audience === 'public'} onClick={() => setAudience('public')}>
              <Earth size={17} />
              Public post
            </button>
          </div>
          <span className="audience-stats" aria-live="polite">
            {visible} visible · {total - visible} covered
          </span>
        </section>
        <aside className="inspector group-inspector">
          <div className="people">
            <div className="section-title">
              <h2>
                <UsersRound size={21} />
                Photo permissions
              </h2>
              {!!total && (
                <span className="count" title="Responses received">
                  {total - pending.length}/{total}
                </span>
              )}
            </div>
            <p className="explainer">
              {!total
                ? 'No faces found. Check for anything missed.'
                : example
                  ? 'Sample choices are shown. Tap a person to collect their own response.'
                  : 'Tap each person to ask where they can appear. No answer keeps them covered.'}
            </p>
            {!!failed.length && (
              <p className="inline-warning">
                Scan incomplete for {failed.join(', ')}.{' '}
                <button className="link" onClick={onRetry}>
                  Retry
                </button>
              </p>
            )}
            <div className="people-list">
              {people.map((person, i) => {
                const choice = answers[person.id] ?? 'pending'
                const Icon = icons[choice]
                return (
                  <button
                    className={'person-row ' + (hover === i ? 'active' : '')}
                    key={person.id}
                    aria-label={'Choose for ' + indexName(i)}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(-1)}
                    onClick={() => ask(i)}
                  >
                    <Thumbnail region={person} source={source} />
                    <span>
                      <b>{indexName(i)}</b>
                      <small className={'choice ' + choice}>
                        <Icon size={13} />
                        {labels[choice]}
                      </small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                )
              })}
            </div>
            {total === 0 ? (
              <button className="btn start" onClick={editor}>
                Open redaction editor <ArrowRight size={16} />
              </button>
            ) : example ? (
              <button
                className="btn start"
                onClick={() => {
                  setAnswers({})
                  setExample(false)
                  ask(0)
                }}
              >
                Collect choices <ArrowRight size={17} />
              </button>
            ) : pending.length ? (
              <button className="btn start" onClick={() => ask(people.indexOf(pending[0]))}>
                Ask next person <ArrowRight size={17} />
              </button>
            ) : (
              <button className="btn start answered" onClick={() => setModal('reset')}>
                <Check size={16} />
                All answered <RotateCcw size={15} />
              </button>
            )}
            {!example && pending.length > 0 && pending.length !== total && (
              <button className="clear-answer" onClick={() => setModal('reset')}>
                Reset choices
              </button>
            )}
          </div>
          <div className="covers">
            <h2>Cover style</h2>
            <div>
              {(['Stickers', 'Solid'] as const).map((v) => (
                <button key={v} aria-pressed={style === v} onClick={() => setStyle(v)}>
                  {v === 'Stickers' ? <Smile size={19} /> : <Square size={16} fill="currentColor" />}
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="group-info">
            <ShieldCheck size={19} />
            <span>
              {fixed + manual.length > 0
                ? `${fixed + manual.length} extra areas covered in both copies. `
                : ''}{' '}
              {picture.metadata === 'GPS found'
                ? 'GPS and camera data removed on export.'
                : 'Original metadata removed on export.'}
            </span>
          </div>
        </aside>
      </div>
      {modal === 'ask' && (
        <Ask
          source={source}
          index={index}
          person={people[index]}
          saved={example ? 'pending' : (answers[people[index].id] ?? 'pending')}
          onAnswer={answer}
          onClose={close}
        />
      )}
      {modal === 'reset' && (
        <Dialog title="Clear everyone’s choices?" onClose={close}>
          <p>This will cover all faces again. Copies already downloaded stay unchanged.</p>
          <button
            className="btn primary confirm-answer"
            onClick={() => {
              setAnswers({})
              close()
            }}
          >
            Clear choices
          </button>
        </Dialog>
      )}
      {modal === 'export' && (
        <GroupExport
          source={source}
          masks={exportMasks}
          answers={answers}
          style={style}
          failed={failed}
          onClose={close}
          onRepair={(regions) => {
            setManual([...manual, ...regions])
            setExportMasks([...exportMasks, ...regions])
          }}
        />
      )}
    </>
  )
}

export function GroupLoading({ file }: { file: ReactNode }) {
  return (
    <>
      <div className="file-bar">{file}</div>
      <div className="loading">
        <LoaderCircle className="spin" />
        Checking faces, text and codes…
      </div>
    </>
  )
}
