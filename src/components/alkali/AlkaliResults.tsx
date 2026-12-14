import { Link } from 'react-router-dom'
import Icon from '../Icon'
import { useT } from '../../i18n/useLang'
import type { ReactionResult } from '../../sim/alkali'
import { CORRECT_RANKING, diagnoseAlkali, rankingCorrect } from '../../sim/alkaliDiagnosis'
import { useAlkali, type AlkaliTrial, type MetalId } from '../../store/alkali'

const METALS: MetalId[] = ['Li', 'Na', 'K']

/** Short observation for the table (lab-book style). */
export function useObservationText() {
  const t = useT()
  return (r: ReactionResult) =>
    [
      r.melted ? t('ak.obs.melted') : t('ak.obs.notMelted'),
      t(`ak.obs.move.${r.movement}`),
      t(`ak.obs.sound.${r.sound}`),
      r.flame === 'lilac' ? t('ak.obs.flame.lilac') : r.flame === 'yellow' ? t('ak.obs.flame.yellow') : t('ak.obs.flame.none'),
      r.exploded ? t('ak.obs.exploded') : t('ak.obs.gone'),
      t('ak.obs.lasted').replace('{s}', String(r.durationS)),
    ].join(' ')
}

export function ResultsTable({ trials, printable = false }: { trials: AlkaliTrial[]; printable?: boolean }) {
  const t = useT()
  const obs = useObservationText()
  const done = trials.filter((x) => x.result)
  if (done.length === 0) return <p className="text-sm text-ink-soft">{t('ak.res.empty')}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b-2 border-ink/70 text-ink">
            <th className="py-2 pr-2 font-semibold">{t('ak.res.metal')}</th>
            <th className="py-2 pr-2 font-semibold">{t('ak.res.obs')}</th>
            <th className="py-2 pr-2 font-semibold">{t('ak.res.litmus')}</th>
            <th className="py-2 font-semibold whitespace-nowrap">{t('ak.res.cond')}</th>
          </tr>
        </thead>
        <tbody>
          {done.map((x) => (
            <tr key={x.n} className="border-b border-line align-top">
              <td className="py-2 pr-2 font-semibold whitespace-nowrap text-ink">
                {x.metal} <span className="font-normal text-ink-soft">({t(`ak.metal.${x.metal}`)})</span>
                {x.mistakes.length > 0 && !printable && (
                  <span
                    className="ml-1.5 inline-block h-2 w-2 rounded-full bg-[#d8343f] align-middle"
                    title={t('ak.res.hasMistakes')}
                    aria-label={t('ak.res.hasMistakes')}
                  />
                )}
              </td>
              <td className="py-2 pr-2 text-ink">{obs(x.result!)}</td>
              <td className="py-2 pr-2 whitespace-nowrap text-ink">
                {x.litmus ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`h-3 w-1.5 rounded-sm ${x.litmus === 'blue' ? 'bg-[#3b6fd8]' : 'bg-[#d9475a]'}`} />
                    {x.litmus === 'blue' ? t('ak.res.blue') : t('ak.res.red')}
                  </span>
                ) : (
                  '—'
                )}
              </td>
              <td className="py-2 whitespace-nowrap text-ink-soft">
                {x.sizeMm} mm · {x.volumeL.toFixed(1)} L · {x.tempC} °C
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Student puts the metals in order of reactivity, then checks. */
export function RankingQuestion() {
  const t = useT()
  const trials = useAlkali((s) => s.trials)
  const ranking = useAlkali((s) => s.ranking)
  const checked = useAlkali((s) => s.rankingChecked)
  const setRanking = useAlkali((s) => s.setRanking)
  const check = useAlkali((s) => s.checkRanking)
  const d = diagnoseAlkali(trials)

  if (!d.allTested) {
    return (
      <p className="text-sm text-ink-soft">
        {t('ak.rank.locked').replace('{n}', String(3 - d.testedMetals.length))}
      </p>
    )
  }
  const ok = rankingCorrect(ranking)
  return (
    <div>
      <p className="text-sm font-semibold text-ink">{t('ak.rank.q')}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="grid h-12 min-w-20 place-items-center rounded-xl border-2 border-dashed border-line px-2 text-center text-sm font-semibold text-ink"
          >
            {ranking[i] ? (
              <span>
                {i + 1}. {ranking[i]}
              </span>
            ) : (
              <span className="text-ink-soft">{i === 0 ? t('ak.rank.most') : i === 2 ? t('ak.rank.least') : `${i + 1}.`}</span>
            )}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {METALS.filter((m) => !ranking.includes(m)).map((m) => (
          <button
            key={m}
            onClick={() => setRanking([...ranking, m])}
            className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-paper-2"
          >
            {m} · {t(`ak.metal.${m}`)}
          </button>
        ))}
        {ranking.length > 0 && (
          <button onClick={() => setRanking([])} className="min-h-11 px-3 text-sm font-semibold text-ink-soft underline">
            {t('ak.rank.clear')}
          </button>
        )}
        {ranking.length === 3 && !checked && (
          <button onClick={check} className="min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90">
            {t('ak.rank.check')}
          </button>
        )}
      </div>
      {checked && (
        <div className={`mt-3 rounded-xl p-3 text-sm ring-1 ${ok ? 'bg-mint/30 ring-mint' : 'bg-pink/30 ring-pink'}`}>
          <p className="font-semibold text-ink">{ok ? t('ak.rank.right') : t('ak.rank.wrong')}</p>
          {ok ? (
            <p className="mt-1 text-ink">{t('ak.rank.why')}</p>
          ) : (
            <p className="mt-1 text-ink">{t('ak.rank.hint')}</p>
          )}
          {ok && <p className="mt-1 font-pen text-lg text-[#24408e]">{CORRECT_RANKING.join(' > ')}</p>}
        </div>
      )}
    </div>
  )
}

/** Safety & method score with what went well / what to fix. */
export function AlkaliDiagnosisCard() {
  const t = useT()
  const trials = useAlkali((s) => s.trials)
  const d = diagnoseAlkali(trials)
  if (d.testedMetals.length === 0) return null
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  const good = [
    d.safe && t('ak.dx.goodSafe'),
    d.fair && d.testedMetals.length > 1 && t('ak.dx.goodFair'),
    d.litmusAll && t('ak.dx.goodLitmus'),
    d.allTested && t('ak.dx.goodAll'),
  ].filter(Boolean) as string[]
  return (
    <div>
      <div className="flex items-baseline gap-3">
        <span className={`font-pen text-5xl leading-none font-bold ${tone}`}>{d.score}</span>
        <span className="text-sm text-ink-soft">/ 100 · {t('ak.dx.score')}</span>
      </div>
      {good.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-ink">
          {good.map((g) => (
            <li key={g} className="flex gap-2">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" />
              {g}
            </li>
          ))}
        </ul>
      )}
      {d.mistakes.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm">
          {d.mistakes.map((m) => (
            <li key={m.id} className="rounded-xl bg-pink/20 p-2.5 ring-1 ring-pink/60">
              <p className="font-semibold text-[#b0283a]">
                {t(`err.${m.id}.title`)} <span className="font-normal text-ink-soft">({m.metals.join(', ')})</span>
              </p>
              <p className="mt-0.5 text-ink">→ {t(`err.${m.id}.fix`)}</p>
            </li>
          ))}
        </ul>
      )}
      {!d.litmusAll && <p className="mt-3 text-sm text-ink-soft">• {t('ak.dx.noLitmus')}</p>}
    </div>
  )
}

/** Everything about the results, used in the Results tab and under the lab. */
export default function AlkaliResults() {
  const t = useT()
  const trials = useAlkali((s) => s.trials)
  const any = trials.some((x) => x.result)
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('ak.res.title')}</h3>
        <div className="mt-2">
          <ResultsTable trials={trials} />
        </div>
      </div>
      {any && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.rank.title')}</h3>
          <div className="mt-2">
            <RankingQuestion />
          </div>
        </div>
      )}
      {any && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.dx.title')}</h3>
          <div className="mt-2">
            <AlkaliDiagnosisCard />
          </div>
          <Link
            to="/report/alkali-metals"
            className="mt-4 inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90"
          >
            {t('read.viewReport')} →
          </Link>
        </div>
      )}
    </div>
  )
}
