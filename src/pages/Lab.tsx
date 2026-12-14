import { useT } from '../i18n/useLang'

export default function Lab() {
  const t = useT()
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center text-slate-500">{t('lab.placeholder')}</div>
  )
}
