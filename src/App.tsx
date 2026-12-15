import { HashRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Lab from './pages/Lab'
import Report from './pages/Report'
import Labs from './pages/Labs'
import AlkaliLab from './pages/AlkaliLab'
import AlkaliReport from './pages/AlkaliReport'
import SaltLab from './pages/SaltLab'
import SaltReport from './pages/SaltReport'
import ElectroLab from './pages/ElectroLab'
import ElectroReport from './pages/ElectroReport'

// HashRouter so links work on GitHub Pages and static preview hosting without server config
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/labs" element={<Labs />} />
          <Route path="/lab/alkali-metals" element={<AlkaliLab />} />
          <Route path="/lab/mystery-salt" element={<SaltLab />} />
          <Route path="/lab/electrolysis" element={<ElectroLab />} />
          <Route path="/lab/:experimentId" element={<Lab />} />
          <Route path="/report" element={<Report />} />
          <Route path="/report/alkali-metals" element={<AlkaliReport />} />
          <Route path="/report/mystery-salt" element={<SaltReport />} />
          <Route path="/report/electrolysis" element={<ElectroReport />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
