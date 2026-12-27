export type Step = {
  id: string
  title: string
  tcode: string
  spro: string
  why: string
  needs: string[]
  key_fields: string
  check_table: string
  example: string
  optional: boolean
  verified: boolean
  my_notes: string
  section?: string
  advanced?: boolean
}

export type Module = {
  id: string
  title: string
  area: string
  summary: string
  notes: string
  steps: Step[]
}

export type Progress = {
  learned: boolean
  done_in: string[]
  done_system: boolean
  done_in_ecc: boolean
  revisions: number
  misses: number
  last_revised: string | null
}

export type PlanItem = {
  id: string
  title: string
  area: string
  ready: boolean
  steps: number
  verified: number
  learned: number
  done_in_ecc: number
  done_by_company: Record<string, number>
  revised: number
}

export type Company = {
  code: string
  name: string
  sector: string
  city: string
  region: string
  country: string
  currency: string
  company: string
  chart: string
  fyv: string
  ppv: string
  fsv: string
  controlling_area: string
  plants: string
  build: string
  focus: string
  modules: string[]
}

export type StepRef = {
  module: string
  module_title: string
  position: number
  step: Step
  progress: Progress
}

export type MapLink = {
  from: string
  to: string
  to_module: string
  to_title: string | null
  title: string
  tcode: string
  note: string
  verified: boolean
  derived: boolean
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const j = await res.json()
      if (typeof j.detail === 'string') msg = j.detail
      else if (j.detail) msg = JSON.stringify(j.detail)
    } catch { /* keep status text */ }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

const serverApi = {
  plan: () => call<PlanItem[]>('GET', '/api/plan'),
  module: (id: string) => call<{ module: Module; progress: Record<string, Progress>; version: string }>('GET', `/api/modules/${id}`),
  // base = the version the page loaded; the server refuses the save (409) if the file changed since.
  saveModule: (m: Module, base: string) =>
    call<{ module: Module; progress: Record<string, Progress>; version: string }>('PUT', `/api/modules/${m.id}?base=${encodeURIComponent(base)}`, m),
  steps: () => call<StepRef[]>('GET', '/api/steps'),
  setProgress: (id: string, patch: { learned?: boolean; company?: string; done?: boolean; done_system?: boolean }) =>
    call<Progress>('PATCH', `/api/progress/${id}`, patch),
  companies: () => call<{ companies: Company[]; version: string }>('GET', '/api/companies'),
  saveCompanies: (companies: Company[], base: string) =>
    call<{ companies: Company[]; version: string }>('PUT', `/api/companies?base=${encodeURIComponent(base)}`, { companies }),
  review: (id: string, knew: boolean) => call<Progress>('POST', `/api/progress/${id}/review`, { knew }),
  map: () => call<{ modules: PlanItem[]; links: MapLink[] }>('GET', '/api/map'),
}

export type Api = typeof serverApi

export const DEMO = import.meta.env.VITE_DEMO === '1'
export const REPO = 'https://github.com/Data198/sap-fico-guide'

export const api: Api = DEMO ? (await import('./local')).localApi : serverApi

export function stepLink(id: string) {
  return `/m/${id.split('.')[0]}?s=${encodeURIComponent(id)}`
}

export const emptyProgress: Progress = { learned: false, done_in: [], done_system: false, done_in_ecc: false, revisions: 0, misses: 0, last_revised: null }

export const isAbap = (m: { area: string }) => m.area === 'ABAP'
