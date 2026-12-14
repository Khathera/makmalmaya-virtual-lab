import { useT } from '../../i18n/useLang'
import { useLab } from '../../store/lab'

/** All finished trials, written like a lab notebook table. */
export default function ResultsTable() {
  const t = useT()
  const results = useLab((s) => s.results)
  if (results.length === 0) return null

  return (
    <div className="grid-paper rounded-3xl p-5 ring-1 ring-line">
      <h2 className="font-bold text-ink">{t('results.title')}</h2>
      <table className="mt-3 w-full border-collapse font-hand text-lg text-[#24408e]">
        <thead>
          <tr className="border-b-2 border-ink/60 text-left text-xs leading-tight text-ink">
            <th className="py-1.5 pr-2 font-normal">{t('nb.col.trial')}</th>
            <th className="py-1.5 pr-2 font-normal">{t('results.initial')}</th>
            <th className="py-1.5 pr-2 font-normal">{t('results.final')}</th>
            <th className="py-1.5 font-normal">{t('results.volume')}</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r) => (
            <tr key={r.n} className="border-b border-ink/15">
              <td className="py-1.5 pr-2">{r.n === 0 ? t('trial.rough') : r.n}</td>
              <td className="py-1.5 pr-2">{r.initial.value.toFixed(2)}</td>
              <td className="py-1.5 pr-2">{r.final.value.toFixed(2)}</td>
              <td className="py-1.5">
                {r.volume.toFixed(2)}
                {r.mistakes.length > 0 && (
                  <span className="ml-1 font-pen text-base font-bold text-[#d8343f]" title={t('results.hasMistakes')}>
                    ✗{r.mistakes.length}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-soft">{t('results.note')}</p>
    </div>
  )
}
