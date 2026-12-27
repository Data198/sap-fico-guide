import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { DEMO } from './api'
import App from './App'
import { CompanyProvider } from './company'
import './styles.css'

const Router = DEMO ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <CompanyProvider>
        <App />
      </CompanyProvider>
    </Router>
  </StrictMode>,
)
