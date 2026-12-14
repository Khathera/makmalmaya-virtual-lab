import { useT } from '../i18n/useLang'

export default function Report() {
  const t = useT()
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 text-center text-ink-soft">{t('report.placeholder')}</div>
  )
}
