import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { api, emptyProgress, isAbap, stepLink, type Module, type Progress, type Step, type StepRef } from '../api'
import { useCompany } from '../company'

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'step'
}

const blankStep = (id: string): Step => ({
  id, title: '', tcode: '', spro: '', why: '', needs: [], key_fields: '', check_table: '',
  example: '', optional: false, verified: false, my_notes: '', section: '', advanced: false,
})

export default function ModulePage() {
  const { mid = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const [mod, setMod] = useState<Module | null>(null)
  const [prog, setProg] = useState<Record<string, Progress>>({})
  const [ver, setVer] = useState('')
  const [all, setAll] = useState<StepRef[]>([])
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<{ draft: Step; isNew: boolean; at: number } | null>(null)
  const { companies, current } = useCompany()
  const code = current?.code ?? ''

  const load = () =>
    Promise.all([api.module(mid), api.steps()])
      .then(([m, s]) => { setMod(m.module); setProg(m.progress); setVer(m.version); setAll(s); setError('') })
      .catch(e => setError(String(e.message ?? e)))

  useEffect(() => { setEditing(null); load() }, [mid])

  const index = useMemo(() => new Map(all.map(r => [r.step.id, r])), [all])
  const steps = mod?.steps ?? []
  const selId = params.get('s') ?? steps[0]?.id
  const pos = steps.findIndex(s => s.id === selId)
  const step = pos >= 0 ? steps[pos] : undefined

  const select = (id: string) => { setEditing(null); setParams({ s: id }) }

  const save = async (next: Module, selectId?: string) => {
    try {
      const r = await api.saveModule(next, ver)
      setMod(r.module); setProg(r.progress); setVer(r.version); setError('')
      setAll(await api.steps())
      if (selectId) setParams({ s: selectId })
      return true
    } catch (e) {
      setError(String((e as Error).message ?? e))
      return false
    }
  }

  const setP = async (id: string, patch: { learned?: boolean; company?: string; done?: boolean; done_system?: boolean }) => {
    const p = await api.setProgress(id, patch)
    setProg(prev => ({ ...prev, [id]: p }))
    window.dispatchEvent(new Event('fg:progress'))
  }

  const move = (dir: -1 | 1) => {
    if (!mod || pos < 0) return
    const j = pos + dir
    if (j < 0 || j >= steps.length) return
    const arr = [...steps]
    ;[arr[pos], arr[j]] = [arr[j], arr[pos]]
    save({ ...mod, steps: arr })
  }

  const remove = () => {
    if (!mod || !step) return
    const usedBy = all.filter(r => r.step.needs.includes(step.id)).map(r => r.step.title)
    if (usedBy.length) {
      setError(`Can't delete: these steps need it first: ${usedBy.join(', ')}. Remove it from their "Needs first" before deleting.`)
      return
    }
    if (!confirm(`Delete the step "${step.title}"? Your notes on it will be lost.`)) return
    const arr = steps.filter(s => s.id !== step.id)
    save({ ...mod, steps: arr }, arr[Math.max(0, pos - 1)]?.id)
  }

  const commitEdit = async () => {
    if (!mod || !editing) return
    const d = { ...editing.draft, title: editing.draft.title.trim() }
    if (!d.title) { setError('A step needs a title.'); return }
    const arr = [...steps]
    if (editing.isNew) arr.splice(editing.at, 0, d)
    else arr[editing.at] = d
    if (await save({ ...mod, steps: arr }, d.id)) setEditing(null)
  }

  if (error && !mod) return <div className="page"><p className="alert">{error}</p><Link to="/">Back to modules</Link></div>
  if (!mod) return <div className="page"><p className="muted">Loading…</p></div>

  const usedBy = step ? all.filter(r => r.step.needs.includes(step.id)) : []
  const p = step ? prog[step.id] ?? emptyProgress : emptyProgress
  const abap = isAbap(mod)
  const isDone = (sp: Progress) => (abap ? sp.done_system : sp.done_in.includes(code))
  const L = abap
    ? { where: 'Where', key: 'Key points', check: 'Try it in', example: 'FICO link' }
    : { where: 'SPRO', key: 'Key fields', check: 'Check it in table', example: 'Fictional Motors' }

  return (
    <div className="page">
      <header className="phead">
        <div>
          <span className="small">{mod.area}</span>
          <h1>{mod.title}</h1>
          {mod.summary && <p className="muted">{mod.summary}</p>}
        </div>
      </header>
      {mod.notes && <p className="note">{mod.notes}</p>}
      {!abap && current && !current.modules.includes(mod.id) && (
        <p className="note">This module isn't in {current.code}'s practice scope ({current.sector}). You can still tick steps here, or switch company in the sidebar.</p>
      )}
      {error && <p className="alert" role="alert">{error}</p>}

      <div className="split">
        <ol className="path">
          {steps.map((s, i) => {
            const sp = prog[s.id] ?? emptyProgress
            const head = (s.section ?? '') !== (i > 0 ? steps[i - 1].section ?? '' : '') && s.section
            return (
              <li key={s.id}>
                {head && <div className="psec">{s.section}</div>}
                <button className={`pitem ${s.id === selId ? 'active' : ''}`} onClick={() => select(s.id)}>
                  <span className={`dot ${isDone(sp) ? 'done' : sp.learned || sp.done_in_ecc ? 'half' : ''}`}>{isDone(sp) ? <Check size={12} /> : i + 1}</span>
                  <span className="pt">
                    <span className="lbl">{s.title}</span>
                    <span className="small">
                      {s.tcode || 'no T-code'}
                      {s.optional && ' · optional'}
                      {s.advanced && ' · advanced'}
                      {!s.verified && ' · unverified'}
                      {!abap && sp.done_in.length > 0 && ` · ${sp.done_in.length}/${companies.length} cos`}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
          <li>
            <button className="pitem add" onClick={() => setEditing({ draft: blankStep(''), isNew: true, at: steps.length })}>
              <span className="dot"><Plus size={12} /></span><span className="lbl">Add a step at the end</span>
            </button>
          </li>
        </ol>

        <section>
          {editing ? (
            <Editor
              mod={mod}
              all={all}
              value={editing.draft}
              isNew={editing.isNew}
              onChange={draft => setEditing({ ...editing, draft })}
              onCancel={() => { setEditing(null); setError('') }}
              onSave={commitEdit}
            />
          ) : step ? (
            <article className="card stepcard">
              <div className="row between">
                <span className="small">{mod.area} · {mod.title} · Step {pos + 1} of {steps.length}</span>
                <span className="row gap">
                  {step.section && <span className="tag">{step.section}</span>}
                  {step.advanced && <span className="tag extra" title="Goes further than a first pass needs">advanced</span>}
                  {step.optional && <span className="tag">optional</span>}
                  {step.verified
                    ? <span className="tag pos">verified</span>
                    : <span className="tag warn">unverified</span>}
                </span>
              </div>
              <div className="row between title">
                <h2>{step.title}</h2>
                {step.tcode && <span className="tc big">{step.tcode}</span>}
              </div>
              {step.spro && <p className="spro"><b>{L.where}</b> {step.spro}</p>}

              <dl className="facts">
                {step.why && <><dt>Why</dt><dd>{step.why}</dd></>}
                <dt>Needs first</dt>
                <dd>
                  {step.needs.length ? step.needs.map(n => <Ref key={n} id={n} index={index} />) : <span className="muted">Nothing: can be done first</span>}
                </dd>
                <dt>Next</dt>
                <dd>
                  {steps[pos + 1] ? <Ref id={steps[pos + 1].id} index={index} /> : <span className="muted">Last step of this module</span>}
                  {usedBy.length > 0 && <div className="small">Needed by: {usedBy.map(r => <Ref key={r.step.id} id={r.step.id} index={index} />)}</div>}
                </dd>
                {step.key_fields && <><dt>{L.key}</dt><dd>{step.key_fields}</dd></>}
                {step.check_table && <><dt>{L.check}</dt><dd className="mono">{step.check_table}</dd></>}
                {step.example && <><dt>{L.example}</dt><dd>{step.example}</dd></>}
                <dt>My notes</dt>
                <dd>{step.my_notes ? <span className="pre">{step.my_notes}</span> : <span className="muted">None yet. Use Edit to add what you saw in ECC.</span>}</dd>
              </dl>

              <div className="status">
                <label><input type="checkbox" checked={p.learned} onChange={e => setP(step.id, { learned: e.target.checked })} /> Learned</label>
                {abap ? (
                  <label><input type="checkbox" checked={p.done_system} onChange={e => setP(step.id, { done_system: e.target.checked })} /> Done in system</label>
                ) : (
                <span className="cochips" role="group" aria-label="Done in ECC, per company">
                  <span className="small">Done in ECC:</span>
                  {companies.map(c => {
                    const on = p.done_in.includes(c.code)
                    return (
                      <button key={c.code} type="button" aria-pressed={on}
                        className={`chip ${on ? 'on' : ''} ${c.code === code ? 'cur' : ''}`}
                        title={`${c.name}: ${on ? 'done, click to undo' : 'not done yet, click when done'}`}
                        onClick={() => setP(step.id, { company: c.code, done: !on })}>
                        {on && <Check size={12} />}{c.code}
                      </button>
                    )
                  })}
                </span>
                )}
                <span className="small">
                  Revised {p.revisions} {p.revisions === 1 ? 'time' : 'times'}
                  {p.misses > 0 && ` · missed ${p.misses}`}
                  {p.last_revised && ` · last ${p.last_revised}`}
                </span>
                {!step.verified && (
                  <button className="btn" onClick={() => save({ ...mod, steps: steps.map(s => s.id === step.id ? { ...s, verified: true } : s) })}
                    title="Mark verified once the T-code and SPRO path match your own ECC system">
                    <Check size={16} /> Mark verified
                  </button>
                )}
              </div>

              <div className="row between actions">
                <span className="row gap">
                  <button className="btn" disabled={pos === 0} onClick={() => select(steps[pos - 1].id)}><ArrowLeft size={16} /> Previous</button>
                  <button className="btn" disabled={pos === steps.length - 1} onClick={() => select(steps[pos + 1].id)}>Next <ArrowRight size={16} /></button>
                </span>
                <span className="row gap">
                  <button className="btn" onClick={() => setEditing({ draft: { ...step }, isNew: false, at: pos })}><Pencil size={16} /> Edit</button>
                  <button className="btn icon" title="Move up" disabled={pos === 0} onClick={() => move(-1)}><ChevronUp size={16} /></button>
                  <button className="btn icon" title="Move down" disabled={pos === steps.length - 1} onClick={() => move(1)}><ChevronDown size={16} /></button>
                  <button className="btn" onClick={() => setEditing({ draft: blankStep(''), isNew: true, at: pos + 1 })}><Plus size={16} /> Add step after</button>
                  <button className="btn icon danger" title="Delete step" onClick={remove}><Trash2 size={16} /></button>
                </span>
              </div>
            </article>
          ) : (
            <p className="muted">This module has no steps yet. Add the first one.</p>
          )}
        </section>
      </div>
    </div>
  )
}

function Ref({ id, index }: { id: string; index: Map<string, StepRef> }) {
  const r = index.get(id)
  return (
    <Link to={stepLink(id)} className="ref">
      {r ? r.step.title : id}
      {r?.step.tcode && <span className="tc">{r.step.tcode}</span>}
    </Link>
  )
}

function Editor(props: {
  mod: Module
  all: StepRef[]
  value: Step
  isNew: boolean
  onChange: (s: Step) => void
  onCancel: () => void
  onSave: () => void
}) {
  const { mod, all, value: v, isNew, onChange, onCancel, onSave } = props
  const [idTouched, setIdTouched] = useState(false)
  const set = <K extends keyof Step>(k: K, val: Step[K]) => {
    const next = { ...v, [k]: val }
    if (k === 'title' && isNew && !idTouched) next.id = `${mod.id}.${slug(String(val))}`
    onChange(next)
  }
  const options = all.filter(r => r.step.id !== v.id)

  return (
    <form className="card editor" onSubmit={e => { e.preventDefault(); onSave() }}>
      <h2>{isNew ? 'New step' : `Edit: ${v.title}`}</h2>
      <div className="fgrid">
        <label className="wide">Title<input value={v.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Define company code" autoFocus /></label>
        <label>T-code<input value={v.tcode} onChange={e => set('tcode', e.target.value.toUpperCase())} placeholder="OX02" /></label>
        <label>Step id
          <input value={v.id} disabled={!isNew} onChange={e => { setIdTouched(true); set('id', e.target.value) }} />
          {isNew && <span className="small">Must start with "{mod.id}." Fixed once saved.</span>}
        </label>
        <label className="wide">SPRO path<input value={v.spro} onChange={e => set('spro', e.target.value)} placeholder="Enterprise Structure → Definition → …" /></label>
        <label>Section<input value={v.section ?? ''} onChange={e => set('section', e.target.value)} placeholder="e.g. Master data" /></label>
        <label className="wide">Why<textarea rows={3} value={v.why} onChange={e => set('why', e.target.value)} /></label>
        <label className="wide">Needs first
          <select multiple size={6} value={v.needs} onChange={e => set('needs', Array.from(e.target.selectedOptions, o => o.value))}>
            {options.map(r => <option key={r.step.id} value={r.step.id}>{r.module_title} · {r.position}. {r.step.title} {r.step.tcode && `(${r.step.tcode})`}</option>)}
          </select>
          <span className="small">Ctrl+click to choose several.</span>
        </label>
        <label className="wide">Key fields<input value={v.key_fields} onChange={e => set('key_fields', e.target.value)} /></label>
        <label>Check it in table<input value={v.check_table} onChange={e => set('check_table', e.target.value)} /></label>
        <label className="wide">Fictional Motors example<input value={v.example} onChange={e => set('example', e.target.value)} /></label>
        <label className="wide">My notes<textarea rows={4} value={v.my_notes} onChange={e => set('my_notes', e.target.value)} placeholder="What you saw in ECC, things to remember, mistakes you made" /></label>
        <label className="check"><input type="checkbox" checked={v.optional} onChange={e => set('optional', e.target.checked)} /> Optional step</label>
        <label className="check"><input type="checkbox" checked={!!v.advanced} onChange={e => set('advanced', e.target.checked)} /> Advanced step</label>
        <label className="check"><input type="checkbox" checked={v.verified} onChange={e => set('verified', e.target.checked)} /> Verified in my ECC system</label>
      </div>
      <div className="row gap end">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn primary">Save step</button>
      </div>
    </form>
  )
}
