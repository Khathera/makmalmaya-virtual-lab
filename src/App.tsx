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
import RateLab from './pages/RateLab'
import RateReport from './pages/RateReport'
import HeatLab from './pages/HeatLab'
import HeatReport from './pages/HeatReport'
import CellLab from './pages/CellLab'
import CellReport from './pages/CellReport'
import PendulumLab from './pages/PendulumLab'
import PendulumReport from './pages/PendulumReport'
import DepthLab from './pages/DepthLab'
import DepthReport from './pages/DepthReport'
import RadioLab from './pages/RadioLab'
import RadioReport from './pages/RadioReport'
import PhotoLab from './pages/PhotoLab'
import PhotoReport from './pages/PhotoReport'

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
          <Route path="/lab/rate-of-reaction" element={<RateLab />} />
          <Route path="/lab/neutralisation" element={<HeatLab />} />
          <Route path="/lab/voltaic-cell" element={<CellLab />} />
          <Route path="/lab/pendulum" element={<PendulumLab />} />
          <Route path="/lab/real-depth" element={<DepthLab />} />
          <Route path="/lab/radioactivity" element={<RadioLab />} />
          <Route path="/lab/photosynthesis" element={<PhotoLab />} />
          <Route path="/lab/:experimentId" element={<Lab />} />
          <Route path="/report" element={<Report />} />
          <Route path="/report/alkali-metals" element={<AlkaliReport />} />
          <Route path="/report/mystery-salt" element={<SaltReport />} />
          <Route path="/report/electrolysis" element={<ElectroReport />} />
          <Route path="/report/rate-of-reaction" element={<RateReport />} />
          <Route path="/report/neutralisation" element={<HeatReport />} />
          <Route path="/report/voltaic-cell" element={<CellReport />} />
          <Route path="/report/pendulum" element={<PendulumReport />} />
          <Route path="/report/real-depth" element={<DepthReport />} />
          <Route path="/report/radioactivity" element={<RadioReport />} />
          <Route path="/report/photosynthesis" element={<PhotoReport />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
