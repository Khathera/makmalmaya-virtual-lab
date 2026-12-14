import { useT } from '../../i18n/useLang'
import { concordance, diagnose, type Effect } from '../../sim/diagnosis'
import { useLab } from '../../store/lab'

const RED = 'text-[#d8343f]'
const BLUE = 'text-[#24408e]'

function EffectTag({ effect }: { effect: Effect }) {
  const t = useT()
  if (effect === 'none') return null
  const style =
    effect === 'tooHigh'
      ? 'bg-[#fde5e7] text-[#b3202b]'
      : effect === 'tooLow'
        ? 'bg-[#e4ecfb] text-[#24408e]'
        : 'bg-paper-2 text-ink'
  const arrow = effect === 'tooHigh' ? '▲' : effect === 'tooLow' ? '▼' : '≈'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>
      {arrow} {t(`dx.effect.${effect}`)}
    </span>
  )
}

/** Red-pen "lab doctor": explains the latest finished trial. */
export function DiagnosisPanel() {
  const t = useT()
  const results = useLab((s) => s.results)
  const final = useLab((s) => s.final)
  const last = results[results.length - 1]
  if (!final || !last) return null

  const dx = diagnose(last)
  const rough = last.n === 0
  const perfect = dx.findings.filter((f) => !f.allowedInRough).length === 0

  return (
    <div className="rounded-3xl bg-[#fffdf8] p-5 ring-2 ring-[#d8343f]/40">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-ink">{t('dx.title')}</h2>
          <p className="text-xs text-ink-soft">
            {rough ? t('trial.rough') : `${t('trial.trial')} ${last.n}`} · {t('dx.titre')} {last.volume.toFixed(2)} cm³
          </p>
        </div>
        <div className="text-right">
          <div className={`font-pen text-3xl leading-none font-bold ${perfect ? 'text-[#1f8a5b]' : RED}`}>
            {dx.score}/{dx.outOf}
          </div>
          <div className="text-[11px] text-ink-soft">{t('dx.technique')}</div>
        </div>
      </div>

      {/* Technique checklist */}
      <ul className="mt-3 space-y-1">
        {dx.checks.map((c) => (
          <li key={c.key} className="flex items-start gap-2 text-sm">
            <span className={`w-4 shrink-0 font-bold ${c.skipped ? 'text-ink-soft' : c.ok ? 'text-[#1f8a5b]' : RED}`}>
              {c.skipped ? '–' : c.ok ? '✓' : '✗'}
            </span>
            <span className={c.skipped ? 'text-ink-soft' : 'text-ink'}>
              {t(`dx.check.${c.key}`)}
              {c.skipped && <span className="text-xs"> ({t('dx.notCounted')})</span>}
            </span>
          </li>
        ))}
      </ul>

      {rough && <p className="mt-3 rounded-xl bg-paper p-3 text-xs text-ink-soft">{t('dx.roughNote')}</p>}

      {perfect && !rough && <p className="mt-3 font-pen text-2xl font-bold text-[#1f8a5b]">{t('dx.perfect')}</p>}

      {/* Each mistake, explained */}
      {dx.findings.length > 0 && (
        <ol className="mt-4 space-y-3">
          {dx.findings.map((f, i) => (
            <li key={f.id} className={`rounded-2xl bg-white p-3 ring-1 ring-line ${f.allowedInRough ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`font-pen text-xl leading-tight font-bold ${RED}`}>
                  {i + 1}. {t(`dx.${f.id}.title`)}
                </span>
                <EffectTag effect={f.effect} />
              </div>
              <dl className="mt-2 space-y-1.5 text-sm leading-snug">
                <div>
                  <dt className="inline font-semibold text-ink">{t('dx.what')} </dt>
                  <dd className="inline text-ink">
                    {t(`dx.${f.id}.what`)}
                    {f.amount !== undefined && f.amount > 0 && (
                      <b className={RED}> ({f.amount.toFixed(2)} cm³)</b>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-ink">{t('dx.why')} </dt>
                  <dd className="inline text-ink-soft">{t(`dx.${f.id}.why`)}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-ink">{t('dx.effectLabel')} </dt>
                  <dd className="inline text-ink-soft">{t(`dx.${f.id}.effect`)}</dd>
                </div>
              </dl>
              <p className={`mt-2 font-pen text-lg leading-snug font-semibold ${BLUE}`}>→ {t(`dx.${f.id}.fix`)}</p>
              {f.allowedInRough && <p className="mt-1 text-xs text-ink-soft">{t('dx.okInRough')}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** KSSM concordance check across the accurate trials. */
export function ConcordanceCard() {
  const t = useT()
  const results = useLab((s) => s.results)
  if (results.length === 0) return null
  const c = concordance(results)

  let body: React.ReactNode
  if (c.count < 2) {
    body = <p className="text-sm text-ink">{c.count === 0 ? t('cc.needAccurate') : t('cc.needOneMore')}</p>
  } else if (c.concordant && c.pair && c.average !== null) {
    const [a, b] = c.pair
    body = (
      <>
        <p className="text-sm text-ink">
          ✓ {t('cc.agree')} {a.n} &amp; {b.n}: {a.volume.toFixed(2)} cm³ {t('cc.and')} {b.volume.toFixed(2)} cm³ ({t('cc.diff')}{' '}
          {c.diff?.toFixed(2)} cm³)
        </p>
        <p className="mt-2 font-hand text-2xl text-[#24408e]">
          {t('nb.average')} = ({a.volume.toFixed(2)} + {b.volume.toFixed(2)}) ÷ 2 ={' '}
          <span className="marker-underline px-1">{c.average.toFixed(2)} cm³</span>
        </p>
      </>
    )
  } else {
    body = (
      <p className="text-sm text-ink">
        <span className={`font-bold ${RED}`}>✗</span> {t('cc.notYet')} {c.diff?.toFixed(2)} cm³. {t('cc.repeat')}
      </p>
    )
  }

  return (
    <div
      className={`rounded-3xl p-5 ring-1 ${c.concordant ? 'bg-mint/25 ring-mint' : 'bg-white ring-line'}`}
    >
      <h2 className="font-bold text-ink">{t('cc.title')}</h2>
      <p className="mb-2 text-xs text-ink-soft">{t('cc.rule')}</p>
      {body}
    </div>
  )
}
