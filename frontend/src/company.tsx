import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Company } from './api'

type Ctx = {
  companies: Company[]
  current: Company | undefined
  setCurrent: (code: string) => void
  version: string
  reload: () => Promise<void>
}

const CompanyContext = createContext<Ctx>({ companies: [], current: undefined, setCurrent: () => {}, version: '', reload: async () => {} })

const KEY = 'fg.company'

export function CompanyProvider({ children }: { children: ReactNode }) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [version, setVersion] = useState('')
  const [code, setCode] = useState(() => localStorage.getItem(KEY) ?? '')

  const reload = useCallback(async () => {
    try { const r = await api.companies(); setCompanies(r.companies); setVersion(r.version) } catch { setCompanies([]) }
  }, [])
  useEffect(() => { reload() }, [reload])

  const setCurrent = (c: string) => { localStorage.setItem(KEY, c); setCode(c) }
  const current = companies.find(c => c.code === code) ?? companies[0]

  return <CompanyContext.Provider value={{ companies, current, setCurrent, version, reload }}>{children}</CompanyContext.Provider>
}

export const useCompany = () => useContext(CompanyContext)
