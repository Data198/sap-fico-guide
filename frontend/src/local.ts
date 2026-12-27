// The same API as backend/main.py, running in the browser for the static demo.
// Content is bundled; ticks and edits are kept in localStorage.
// Types only: api.ts waits for this file, so importing values from it would deadlock.
import type { Api, Company, MapLink, Module, PlanItem, Progress } from './api'
import plan from '../../content/plan.json'
import links from '../../content/links.json'
import companyFile from '../../content/companies.json'

const files = import.meta.glob<Module>('../../content/modules/*.json', { eager: true, import: 'default' })
const bundled: Record<string, Module> = Object.fromEntries(Object.values(files).map(m => [m.id, m]))
const order = (Array.isArray(plan) ? plan : (plan as { modules: unknown }).modules) as { id: string; title: string; area: string }[]

const emptyProgress: Progress = { learned: false, done_in: [], done_system: false, done_in_ecc: false, revisions: 0, misses: 0, last_revised: null }

type Store = { modules: Record<string, Module>; companies: Company[] | null; progress: Record<string, Progress> }
const KEY = 'fg.demo'

function read(): Store {
  const empty: Store = { modules: {}, companies: null, progress: {} }
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return empty }
}
const write = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s))

const mod = (s: Store, id: string): Module | undefined => s.modules[id] ?? bundled[id]
const mods = (s: Store) => order.map(p => mod(s, p.id)).filter((m): m is Module => !!m)
const comps = (s: Store) => s.companies ?? (companyFile.companies as Company[])

function prog(s: Store, id: string): Progress {
  const p = { ...emptyProgress, ...s.progress[id] }
  return { ...p, done_in_ecc: p.done_in.length > 0 || p.done_system }
}

const version = (v: unknown) => {
  let h = 0
  for (const c of JSON.stringify(v)) h = (h * 31 + c.charCodeAt(0)) | 0
  return String(h)
}
const STALE = 'This page is out of date: it was changed in another tab. Your edit was NOT saved. Reload the page, then make the edit again.'

function planOf(s: Store): PlanItem[] {
  return order.map(p => {
    const m = mod(s, p.id)
    const steps = m?.steps ?? []
    const sp = steps.map(x => prog(s, x.id))
    return {
      ...p,
      ready: !!m,
      steps: steps.length,
      verified: steps.filter(x => x.verified).length,
      learned: sp.filter(x => x.learned).length,
      done_in_ecc: sp.filter(x => x.done_in_ecc).length,
      done_by_company: Object.fromEntries(comps(s).map(c => [c.code, sp.filter(x => x.done_in.includes(c.code)).length])),
      revised: sp.filter(x => x.revisions > 0).length,
    }
  })
}

function moduleOf(s: Store, id: string) {
  const m = mod(s, id)
  if (!m) throw new Error('Module not built yet')
  return { module: m, progress: Object.fromEntries(m.steps.map(x => [x.id, prog(s, x.id)])), version: version(m) }
}

export const localApi: Api = {
  plan: async () => planOf(read()),
  module: async id => moduleOf(read(), id),
  saveModule: async (m, base) => {
    const s = read()
    if (base !== version(mod(s, m.id))) throw new Error(STALE)
    const ids = m.steps.map(x => x.id)
    if (new Set(ids).size !== ids.length) throw new Error('Two steps have the same id')
    const bad = ids.filter(i => !i.startsWith(`${m.id}.`))
    if (bad.length) throw new Error(`Step ids must start with '${m.id}.': ${bad.join(', ')}`)
    s.modules[m.id] = m
    write(s)
    return moduleOf(s, m.id)
  },
  steps: async () => {
    const s = read()
    return mods(s).flatMap(m => m.steps.map((step, i) => (
      { module: m.id, module_title: m.title, position: i + 1, step, progress: prog(s, step.id) })))
  },
  setProgress: async (id, patch) => {
    const s = read()
    const p = prog(s, id)
    if (patch.learned !== undefined) p.learned = patch.learned
    if (patch.done_system !== undefined) p.done_system = patch.done_system
    if (patch.company !== undefined && patch.done !== undefined) {
      const rest = p.done_in.filter(c => c !== patch.company)
      p.done_in = (patch.done ? [...rest, patch.company] : rest).sort()
    }
    s.progress[id] = p
    write(s)
    return prog(s, id)
  },
  companies: async () => { const c = comps(read()); return { companies: c, version: version(c) } },
  saveCompanies: async (next, base) => {
    const s = read()
    const old = comps(s)
    if (base !== version(old)) throw new Error(STALE)
    const clean = next.map(c => ({ ...c, code: c.code.trim().toUpperCase() }))
    const codes = clean.map(c => c.code)
    if (codes.some(c => !c)) throw new Error('A company needs a code.')
    if (new Set(codes).size !== codes.length) throw new Error('Two companies have the same company code')
    // A renamed code (same position) carries its ticks along.
    const renamed = Object.fromEntries(old.map((o, i) => [o.code, codes[i]]))
    for (const p of Object.values(s.progress)) p.done_in = p.done_in.map(c => renamed[c] ?? c).sort()
    s.companies = clean
    write(s)
    return { companies: clean, version: version(clean) }
  },
  review: async (id, knew) => {
    const s = read()
    const p = prog(s, id)
    s.progress[id] = { ...p, revisions: p.revisions + 1, misses: p.misses + (knew ? 0 : 1), last_revised: new Date().toLocaleDateString('en-CA') }
    write(s)
    return prog(s, id)
  },
  map: async () => {
    const s = read()
    const all = mods(s)
    const at = new Map(all.flatMap(m => m.steps.map(x => [x.id, { m: m.id, title: x.title }] as const)))
    const out: MapLink[] = (links.links as Omit<MapLink, 'to_module' | 'to_title' | 'derived'>[]).map(l => (
      { ...l, to_module: l.to.split('.')[0], to_title: at.get(l.to)?.title ?? null, derived: false }))
    for (const m of all) for (const x of m.steps) for (const n of x.needs) {
      const t = at.get(n)
      if (t && t.m !== m.id) out.push({ from: m.id, to: n, to_module: t.m, to_title: t.title, title: x.title, tcode: x.tcode, note: '', verified: x.verified, derived: true })
    }
    return { modules: planOf(s), links: out }
  },
}
