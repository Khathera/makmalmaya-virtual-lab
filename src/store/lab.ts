import { create } from 'zustand'

export type CameraView = 'overview' | 'burette' | 'flask' | 'free'

interface LabState {
  /** Burette reading at the liquid level (cm³). Starts at 0.00. */
  reading: number
  /** Where the camera should fly to. 'free' = user is orbiting. */
  view: CameraView
  showLabels: boolean
  setView: (v: CameraView) => void
  toggleLabels: () => void
}

export const useLab = create<LabState>((set) => ({
  reading: 0,
  view: 'overview',
  showLabels: true,
  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
}))
