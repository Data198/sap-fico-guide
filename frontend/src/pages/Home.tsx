import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, isAbap, stepLink, type PlanItem, type StepRef } from '../api'
import { useCompany } from '../company'

function Bar({ value, total }: { value: number; total: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0
  return <div className="bar" aria-label={`${pct}%`}><span style={{ width: `${pct}%` }} /></div>
}

export default function Home({ plan }: { plan: PlanItem[] }) {
  const [steps, setSteps] = useState<StepRef[]>([])
  useEffect(() => { api.steps().then(setSteps).catch(() => setSteps([])) }, [])

  const { current } = useCompany()
  const code = current?.code ?? ''
  const inScope = (mid: string) => !current || current.modules.includes(mid)
  const scoped = steps.filter(s => inScope(s.module))
  const total = steps.length
  const done = scoped.filter(s => s.progress.done_in.includes(code)).length
  const verified = steps.filter(s => s.step.verified).length
  const revised = steps.filter(s => s.progress.revisions > 0).length
  const next = scoped.find(s => !s.progress.done_in.includes(code))

  return (
    <div className="page">
      <header className="phead">
        <div>
          <h1>FICO configuration guide</h1>
          <p className="muted">Every configuration step in order: the T-code, the SPRO path, what must come before it, and the Fictional Motors example.</p>
        </div>
      </header>

      <div className="stats">
        <div className="stat"><b className="num">{total}</b><span>steps so far</span></div>
        <div className="stat"><b className="num">{done}<small> / {scoped.length}</small></b><span>done in ECC for {code || 'this company'}</span></div>
        <div className="stat"><b className="num">{verified}</b><span>verified in your system</span></div>
        <div className="stat"><b className="num">{revised}</b><span>revised at least once</span></div>
      </div>

      {next && (
        <Link to={stepLink(next.step.id)} className="card next">
          <span className="small">Continue in {code} with</span>
          <b>{next.step.title}</b>
          {next.step.tcode && <span className="tc">{next.step.tcode}</span>}
          <span className="small">{next.module_title} · step {next.position}</span>
        </Link>
      )}

      <h2 className="sect">FICO modules, in configuration order</h2>
      <div className="grid">
        {plan.filter(m => !isAbap(m)).map((m, i) => {
          const body = (
            <>
              <div className="row between">
                <span className="ordbig">{i + 1}</span>
                <span className={`tag ${m.area === 'CO' ? 'co' : m.area === 'Integration' ? 'int' : ''}`}>{m.area}</span>
              </div>
              <h3>{m.title}</h3>
              {m.ready ? (
                <>
                  {inScope(m.id) ? (
                    <>
                      <span className="small">{m.steps} steps · {m.done_by_company?.[code] ?? 0} done in {code} · {m.verified} verified</span>
                      <Bar value={m.done_by_company?.[code] ?? 0} total={m.steps} />
                    </>
                  ) : (
                    <span className="small">{m.steps} steps · not in {code}'s practice scope</span>
                  )}
                </>
              ) : (
                <span className="small">Coming later</span>
              )}
            </>
          )
          return m.ready
            ? <Link key={m.id} to={`/m/${m.id}`} className="card mod">{body}</Link>
            : <div key={m.id} className="card mod off">{body}</div>
        })}
      </div>

      <h2 className="sect">ABAP track</h2>
      <div className="grid">
        {plan.filter(isAbap).map((m, i) => {
          const body = (
            <>
              <div className="row between">
                <span className="ordbig">{i + 1}</span>
                <span className="tag abap">ABAP</span>
              </div>
              <h3>{m.title}</h3>
              {m.ready ? (
                <>
                  <span className="small">{m.steps} steps · {m.done_in_ecc} tried in the system · {m.learned} learned</span>
                  <Bar value={m.done_in_ecc} total={m.steps} />
                </>
              ) : (
                <span className="small">Coming later</span>
              )}
            </>
          )
          return m.ready
            ? <Link key={m.id} to={`/m/${m.id}`} className="card mod">{body}</Link>
            : <div key={m.id} className="card mod off">{body}</div>
        })}
      </div>
    </div>
  )
}
