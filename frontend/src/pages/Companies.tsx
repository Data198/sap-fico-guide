import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { api, isAbap, type Company, type PlanItem } from '../api'
import { useCompany } from '../company'

const FIELDS: [keyof Company, string][] = [
  ['name', 'Name'], ['sector', 'Business'], ['city', 'City'], ['region', 'State / region'],
  ['country', 'Country'], ['currency', 'Currency'], ['company', 'Company (consolidation)'],
  ['chart', 'Chart of accounts'], ['fyv', 'Fiscal year variant'], ['ppv', 'Posting period variant'],
  ['fsv', 'Field status variant'], ['controlling_area', 'Controlling area'], ['plants', 'Plants'],
  ['build', 'How to build it'], ['focus', 'What it makes you practise'],
]

export default function Companies({ plan }: { plan: PlanItem[] }) {
  const { companies, current, setCurrent, version, reload } = useCompany()
  const [edit, setEdit] = useState<{ idx: number; draft: Company } | null>(null)
  const [error, setError] = useState('')
  const fico = plan.filter(m => !isAbap(m))
  const ready = fico.filter(m => m.ready)

  const save = async () => {
    if (!edit) return
    const next = companies.map((c, i) => (i === edit.idx ? edit.draft : c))
    try {
      await api.saveCompanies(next, version)
      await reload()
      if (current?.code === companies[edit.idx].code) setCurrent(edit.draft.code.trim().toUpperCase())
      setEdit(null); setError('')
    } catch (e) {
      setError(String((e as Error).message ?? e))
    }
  }

  return (
    <div className="page">
      <header className="phead">
        <div>
          <h1>Practice companies</h1>
          <p className="muted">
            Five company codes, each built in ECC. Every step is ticked per company, so you can see what you have
            configured where. Pick the company you're working on in the sidebar.
          </p>
        </div>
      </header>
      <p className="note">
        The practice client is shared, so first check in OX02 or table T001 that these codes are free. If one is taken
        (or you were given a prefix), change it here with Edit: your ticks move with it.
      </p>
      {error && <p className="alert" role="alert">{error}</p>}

      <h2 className="sect">Done in ECC, per company and module</h2>
      <div className="card mwrap">
        <table className="matrix">
          <thead>
            <tr>
              <th>Company</th>
              {ready.map(m => <th key={m.id} title={m.title}><Link to={`/m/${m.id}`}>{m.id}</Link></th>)}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {companies.map(c => {
              const scope = ready.filter(m => c.modules.includes(m.id))
              const done = scope.reduce((n, m) => n + (m.done_by_company?.[c.code] ?? 0), 0)
              const total = scope.reduce((n, m) => n + m.steps, 0)
              return (
                <tr key={c.code}>
                  <td><b>{c.code}</b> <span className="small">{c.city}</span></td>
                  {ready.map(m => {
                    if (!c.modules.includes(m.id)) return <td key={m.id} className="na" title="Not in this company's scope">–</td>
                    const d = m.done_by_company?.[c.code] ?? 0
                    return <td key={m.id} className={d === m.steps && d > 0 ? 'full' : ''}>{d}/{m.steps}</td>
                  })}
                  <td><b>{done}/{total}</b></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="small">Only modules already in the guide are shown; the rest are coming later.</p>
      </div>

      <h2 className="sect">The companies, in build order</h2>
      <div className="grid wide">
        {companies.map((c, idx) =>
          edit?.idx === idx ? (
            <form key={c.code} className="card editor" onSubmit={e => { e.preventDefault(); save() }}>
              <h2>Edit {c.code}</h2>
              <div className="fgrid">
                <label>Company code<input value={edit.draft.code} maxLength={4}
                  onChange={e => setEdit({ ...edit, draft: { ...edit.draft, code: e.target.value.toUpperCase() } })} /></label>
                {FIELDS.map(([k, label]) => (
                  <label key={k} className={k === 'build' || k === 'focus' || k === 'name' ? 'wide' : ''}>{label}
                    {k === 'build' || k === 'focus'
                      ? <textarea rows={3} value={edit.draft[k] as string} onChange={e => setEdit({ ...edit, draft: { ...edit.draft, [k]: e.target.value } })} />
                      : <input value={edit.draft[k] as string} onChange={e => setEdit({ ...edit, draft: { ...edit.draft, [k]: e.target.value } })} />}
                  </label>
                ))}
                <div className="wide">
                  <span className="small">Modules in its practice scope</span>
                  <div className="modpick">
                    {fico.map(m => (
                      <label key={m.id}>
                        <input type="checkbox" checked={edit.draft.modules.includes(m.id)}
                          onChange={e => setEdit({
                            ...edit,
                            draft: {
                              ...edit.draft,
                              modules: e.target.checked
                                ? fico.map(p => p.id).filter(id => id === m.id || edit.draft.modules.includes(id))
                                : edit.draft.modules.filter(id => id !== m.id),
                            },
                          })} />
                        {m.title}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="row gap end">
                <button type="button" className="btn" onClick={() => { setEdit(null); setError('') }}>Cancel</button>
                <button type="submit" className="btn primary">Save company</button>
              </div>
            </form>
          ) : (
            <article key={c.code} className={`card cocard ${current?.code === c.code ? 'sel' : ''}`}>
              <div className="row between">
                <span className="small">{idx + 1} of {companies.length} · {c.country} · {c.currency}</span>
                <span className="row gap">
                  {current?.code === c.code
                    ? <span className="tag pos">practising now</span>
                    : <button className="btn" onClick={() => setCurrent(c.code)}>Practise this</button>}
                  <button className="btn icon" title="Edit" onClick={() => setEdit({ idx, draft: { ...c, modules: [...c.modules] } })}><Pencil size={16} /></button>
                </span>
              </div>
              <h3><span className="tc big">{c.code}</span>{c.name}</h3>
              <dl className="codl">
                {FIELDS.filter(([k]) => k !== 'name').map(([k, label]) => c[k] ? <FragmentRow key={k} label={label} value={c[k] as string} /> : null)}
              </dl>
            </article>
          ),
        )}
      </div>
    </div>
  )
}

function FragmentRow({ label, value }: { label: string; value: string }) {
  return <><dt>{label}</dt><dd>{value}</dd></>
}
