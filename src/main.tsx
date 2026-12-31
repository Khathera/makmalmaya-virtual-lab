import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted fonts (work offline, no Google request)
import '@fontsource-variable/figtree/wght.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
