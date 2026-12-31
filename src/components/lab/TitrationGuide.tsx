import type { ReactNode } from 'react'
import { useT } from '../../i18n/useLang'
import { concordance } from '../../sim/diagnosis'
import { useLab } from '../../store/lab'
import StepGuide from '../StepGuide'
import AnswerReveal from './AnswerReveal'
import Controls from './Controls'
import ReadingCard from './ReadingCard'

/** The titration Guide: one step at a time; the reading card stays under it. */
export default function TitrationGuide({ about }: { about: ReactNode }) {
  const t = useT()
  const prep = useLab((s) => s.prep)
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const flow = useLab((s) => s.flow)
  const reading = useLab((s) => s.reading)
  const results = useLab((s) => s.results)
  const conc = concordance(results)
  const titrated = !!final || (!!initial && flow === 'closed' && reading > 0)
  const steps = [
    { key: 'pipette', icon: '💧', text: t('g.tt.pipette'), done: prep !== 'empty' },
    { key: 'indicator', icon: '🌸', text: t('g.tt.indicator'), done: prep === 'ready' },
    { key: 'initial', icon: '👁️', text: t('g.tt.initial'), done: !!initial },
    { key: 'titrate', icon: '🔄', text: t('g.tt.titrate'), done: titrated },
    { key: 'final', icon: '👁️', text: t('g.tt.final'), done: !!final },
    { key: 'repeat', icon: '🔁', text: t('g.tt.repeat'), done: conc.concordant },
  ]
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.tt.done')}
      more={
        <>
          <Controls />
          {about}
          <AnswerReveal />
        </>
      }
    >
      <ReadingCard />
    </StepGuide>
  )
}
