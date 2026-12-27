import { useEffect, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Building2, LayoutGrid, Network, Repeat } from 'lucide-react'
import { api, DEMO, isAbap, REPO, type PlanItem } from './api'
import Home from './pages/Home'
import ModulePage from './pages/ModulePage'
import MapPage from './pages/MapPage'
import Revise from './pages/Revise'
import Companies from './pages/Companies'
import { useCompany } from './company'

export default function App() {
  const [plan, setPlan] = useState<PlanItem[]>([])
  const loc = useLocation()
  const { companies, current, setCurrent } = useCompany()

  // Refresh counts whenever the page changes, so the sidebar stays current.
  useEffect(() => {
    api.plan().then(setPlan).catch(() => setPlan([]))
  }, [loc.pathname, loc.search])

  // Ticks on a step page don't change the route, so that page announces them.
  useEffect(() => {
    const refresh = () => { api.plan().then(setPlan).catch(() => {}) }
    window.addEventListener('fg:progress', refresh)
    return () => window.removeEventListener('fg:progress', refresh)
  }, [])

  return (
    <div className="shell">
      <aside className="sb">
        <div className="sbhead">
          <NavLink to="/" className="logo">
            <span className="mark">FG</span>
            <span className="lt">
              <b>FICO guide</b>
              <small>Configuration, step by step</small>
            </span>
          </NavLink>
        </div>
        <label className="cosel">
          <span className="small">Practising in</span>
          <select value={current?.code ?? ''} onChange={e => setCurrent(e.target.value)}>
            {companies.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
        </label>
        <nav className="sbnav">
          <NavLink to="/" end className="sbitem"><LayoutGrid size={18} /><span className="lbl">Modules</span></NavLink>
          <NavLink to="/map" className="sbitem"><Network size={18} /><span className="lbl">Integration map</span></NavLink>
          <NavLink to="/companies" className="sbitem"><Building2 size={18} /><span className="lbl">Practice companies</span></NavLink>
          <NavLink to="/revise" className="sbitem"><Repeat size={18} /><span className="lbl">Revise</span></NavLink>
          <div className="sbsec">FICO configuration order</div>
          {plan.filter(m => !isAbap(m)).map((m, i) =>
            m.ready ? (
              <NavLink key={m.id} to={`/m/${m.id}`} className={`sbitem sub ${current && !current.modules.includes(m.id) ? 'dim' : ''}`}
                title={current && !current.modules.includes(m.id) ? `Not in ${current.code}'s practice scope` : undefined}>
                <span className="ord">{i + 1}</span>
                <span className="lbl">{m.title}</span>
                <span className="small">{current && current.modules.includes(m.id) ? `${m.done_by_company?.[current.code] ?? 0}/${m.steps}` : '–'}</span>
              </NavLink>
            ) : (
              <div key={m.id} className="sbitem sub off" title="Coming later">
                <span className="ord">{i + 1}</span>
                <span className="lbl">{m.title}</span>
              </div>
            ),
          )}
          <div className="sbsec">ABAP track</div>
          {plan.filter(isAbap).map((m, i) =>
            m.ready ? (
              <NavLink key={m.id} to={`/m/${m.id}`} className="sbitem sub">
                <span className="ord">{i + 1}</span>
                <span className="lbl">{m.title}</span>
                <span className="small">{m.done_in_ecc}/{m.steps}</span>
              </NavLink>
            ) : (
              <div key={m.id} className="sbitem sub off" title="Coming later">
                <span className="ord">{i + 1}</span>
                <span className="lbl">{m.title}</span>
              </div>
            ),
          )}
        </nav>
        <div className="sbfoot small">
          {DEMO && <p>Live demo: ticks and edits stay in this browser.</p>}
          <a href={REPO} target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<Home plan={plan} />} />
          <Route path="/m/:mid" element={<ModulePage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/companies" element={<Companies plan={plan} />} />
          <Route path="/revise" element={<Revise plan={plan} />} />
          <Route path="*" element={<div className="page"><h1>Not found</h1></div>} />
        </Routes>
      </main>
    </div>
  )
}
