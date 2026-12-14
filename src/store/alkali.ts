import { create } from 'zustand'

export type AlkaliView = 'overview' | 'trough' | 'bottles' | 'tile' | 'free'

interface AlkaliState {
  view: AlkaliView
  showLabels: boolean
  /** Bumped by the ＋/－ buttons; the scene zooms by this factor once */
  zoomRequest: { factor: number; id: number }
  /** Bumped by the ◀/▶ buttons; the scene slides sideways by dx once */
  panRequest: { dx: number; id: number }
  setView: (v: AlkaliView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
}

export const useAlkali = create<AlkaliState>((set) => ({
  view: 'overview',
  showLabels: true,
  zoomRequest: { factor: 1, id: 0 },
  panRequest: { dx: 0, id: 0 },
  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  zoom: (factor) => set((s) => ({ zoomRequest: { factor, id: s.zoomRequest.id + 1 } })),
  pan: (dx) => set((s) => ({ panRequest: { dx, id: s.panRequest.id + 1 } })),
}))
