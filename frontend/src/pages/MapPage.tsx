import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { api, stepLink, type MapLink, type PlanItem } from '../api'

export default function MapPage() {
  const [data, setData] = useState<{ modules: PlanItem[]; links: MapLink[] } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api.map().then(setData).catch(e => setError(String(e.message ?? e))) }, [])

  if (error) return <div className="page"><p className="alert">{error}</p></div>
  if (!data) return <div className="page"><p className="muted">Loading…</p></div>

  const name = new Map(data.modules.map(m => [m.id, m.title]))
  const groups = data.modules
    .map(m => ({ m, links: data.links.filter(l => l.from === m.id) }))
    .filter(g => g.links.length)

  return (
    <div className="page">
      <header className="phead">
        <div>
          <h1>Integration map</h1>
          <p className="muted">The order modules are configured in, and where each one hooks into another. Most links point back to the enterprise structure: everything hangs off the company code.</p>
        </div>
      </header>

      <div className="chain">
        {data.modules.filter(m => m.area !== 'ABAP').map((m, i) => (
          <Fragment key={m.id}>
            {i > 0 && <ArrowRight size={16} className="arrow" />}
            {m.ready
              ? <Link to={`/m/${m.id}`} className="node"><span className="small">{i + 1} · {m.area}</span><b>{m.title}</b><span className="small">{m.steps} steps</span></Link>
              : <div className="node off"><span className="small">{i + 1} · {m.area}</span><b>{m.title}</b><span className="small">coming</span></div>}
          </Fragment>
        ))}
      </div>

      <h2 className="sect">How the modules connect</h2>
      {groups.map(({ m, links }) => (
        <div key={m.id} className="card linkgroup">
          <h3>{m.title}</h3>
          <table className="tbl">
            <thead><tr><th>What</th><th>T-code</th><th>Connects to</th><th /></tr></thead>
            <tbody>
              {links.map((l, i) => (
                <tr key={i}>
                  <td>{l.title}{l.note && <div className="small">{l.note}</div>}</td>
                  <td className="mono">{l.tcode || '—'}</td>
                  <td>
                    {l.to.includes('.')
                      ? <Link to={stepLink(l.to)} className="ref">{name.get(l.to_module)} · {l.to_title ?? l.to}</Link>
                      : <span>{name.get(l.to_module) ?? l.to_module}</span>}
                  </td>
                  <td>{l.verified ? <span className="tag pos">verified</span> : <span className="tag warn">unverified</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <p className="small">Links to modules not built yet live in <span className="mono">guide/content/links.json</span>. Once a module is built, its "Needs first" links to other modules show up here automatically.</p>
    </div>
  )
}
