import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Shuffle } from 'lucide-react'
import { api, stepLink, type PlanItem, type StepRef } from '../api'

function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

export default function Revise({ plan }: { plan: PlanItem[] }) {
  const [all, setAll] = useState<StepRef[]>([])
  const [scope, setScope] = useState('all')
  const [mode, setMode] = useState<'cards' | 'order'>('cards')
  useEffect(() => { api.steps().then(setAll) }, [])

  const ready = plan.filter(m => m.ready)
  const pool = useMemo(() => all.filter(r => scope === 'all' || r.module === scope), [all, scope])

  return (
    <div className="page">
      <header className="phead">
        <div>
          <h1>Revise</h1>
          <p className="muted">Flashcards: recall the T-code, the SPRO path and what must come first. Put in order: rebuild a module's configuration sequence.</p>
        </div>
      </header>
      <div className="row gap toolbar">
        <div className="seg">
          <button className={mode === 'cards' ? 'on' : ''} onClick={() => setMode('cards')}>Flashcards</button>
          <button className={mode === 'order' ? 'on' : ''} onClick={() => setMode('order')}>Put in order</button>
        </div>
        <select value={scope} onChange={e => setScope(e.target.value)}>
          <option value="all">All modules</option>
          {ready.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
        </select>
      </div>
      {mode === 'cards'
        ? <Cards key={scope + all.length} pool={pool} all={all} />
        : scope === 'all'
          ? <p className="muted">Choose one module to put its steps in order.</p>
          : <Order key={scope + all.length} pool={pool} />}
    </div>
  )
}

function Cards({ pool, all }: { pool: StepRef[]; all: StepRef[] }) {
  // Weakest first: fewer revisions and more misses come up earlier.
  const deck = useMemo(
    () => shuffle(pool).sort((a, b) =>
      (a.progress.revisions - 2 * a.progress.misses) - (b.progress.revisions - 2 * b.progress.misses)),
    [pool],
  )
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(false)
  const [score, setScore] = useState({ knew: 0, missed: 0 })
  const names = useMemo(() => new Map(all.map(r => [r.step.id, r.step.title])), [all])

  const card = deck[i]

  const answer = async (knew: boolean) => {
    if (!card) return
    await api.review(card.step.id, knew)
    setScore(s => knew ? { ...s, knew: s.knew + 1 } : { ...s, missed: s.missed + 1 })
    setShown(false)
    setI(i + 1)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'SELECT') return
      if (e.key === ' ' && !shown) { e.preventDefault(); setShown(true) }
      else if (shown && e.key === '1') answer(true)
      else if (shown && e.key === '2') answer(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!deck.length) return <p className="muted">No steps to revise yet.</p>
  if (!card) {
    return (
      <div className="card flash done">
        <h2>Round finished</h2>
        <p>Knew {score.knew} · Missed {score.missed}</p>
        <p className="small">Missed steps come up first next time.</p>
        <button className="btn primary" onClick={() => { setI(0); setScore({ knew: 0, missed: 0 }) }}>Go again</button>
      </div>
    )
  }

  const s = card.step
  return (
    <div className="card flash">
      <div className="row between">
        <span className="small">{card.module_title} · card {i + 1} of {deck.length}</span>
        <span className="small">Knew {score.knew} · Missed {score.missed}</span>
      </div>
      <h2>{s.title}</h2>
      {!shown ? (
        <>
          <p className="muted">Recall: the T-code, the SPRO path, and what must be done before it.</p>
          <button className="btn primary" onClick={() => setShown(true)}>Show answer <span className="kbd">Space</span></button>
        </>
      ) : (
        <>
          <dl className="facts">
            <dt>T-code</dt><dd>{s.tcode ? <span className="tc big">{s.tcode}</span> : <span className="muted">none</span>}</dd>
            <dt>SPRO</dt><dd>{s.spro || <span className="muted">not recorded</span>}</dd>
            <dt>Needs first</dt>
            <dd>{s.needs.length ? s.needs.map(n => <div key={n}>{names.get(n) ?? n}</div>) : <span className="muted">Nothing</span>}</dd>
            {s.check_table && <><dt>Table</dt><dd className="mono">{s.check_table}</dd></>}
          </dl>
          <div className="row gap">
            <button className="btn pos" onClick={() => answer(true)}>Knew it <span className="kbd">1</span></button>
            <button className="btn neg" onClick={() => answer(false)}>Missed it <span className="kbd">2</span></button>
            <Link className="small" to={stepLink(s.id)}>Open the step</Link>
          </div>
        </>
      )}
    </div>
  )
}

function Order({ pool }: { pool: StepRef[] }) {
  const [list, setList] = useState(() => shuffle(pool))
  const [checked, setChecked] = useState(false)

  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= list.length) return
    const r = [...list]
    ;[r[i], r[j]] = [r[j], r[i]]
    setList(r); setChecked(false)
  }
  // A step is in a valid place when everything it needs (within this module) comes before it.
  // SAP allows many valid orders, so this is the real test; the guide's own order is shown as a hint.
  const title = new Map(pool.map(r => [r.step.id, r.step.title]))
  const seen = new Set<string>()
  const missing = list.map(r => {
    const m = r.step.needs.filter(n => title.has(n) && !seen.has(n))
    seen.add(r.step.id)
    return m
  })
  const valid = missing.filter(m => m.length === 0).length
  const sameAsGuide = list.filter((r, i) => r.position === i + 1).length

  return (
    <div className="card order">
      <p className="muted">Arrange the steps in an order you could configure them in, then check. Many orders are valid: a step is wrong only if something it needs comes after it.</p>
      <ol>
        {list.map((r, i) => {
          const ok = missing[i].length === 0
          return (
            <li key={r.step.id} className={checked ? (ok ? 'ok' : 'bad') : ''}>
              <span className="ord">{i + 1}</span>
              <span className="lbl">{r.step.title}</span>
              {checked && !ok && <span className="small">needs first: {missing[i].map(n => title.get(n)).join(', ')}</span>}
              <button className="btn icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ChevronUp size={16} /></button>
              <button className="btn icon" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ChevronDown size={16} /></button>
            </li>
          )
        })}
      </ol>
      <div className="row gap">
        <button className="btn primary" onClick={() => setChecked(true)}>Check order</button>
        <button className="btn" onClick={() => { setList(shuffle(pool)); setChecked(false) }}><Shuffle size={16} /> Shuffle again</button>
        {checked && <span className={valid === list.length ? 'tag pos' : 'tag warn'}>{valid} of {list.length} in a valid place</span>}
        {checked && <span className="small">{sameAsGuide} match the guide's exact order</span>}
      </div>
    </div>
  )
}
