import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useT } from '../../i18n/useLang'
import { useLab } from '../../store/lab'

export default function PhGraph() {
  const t = useT()
  const curve = useLab((s) => s.curve)
  const reading = useLab((s) => s.reading)
  const maxX = Math.max(30, Math.ceil((reading + 2) / 5) * 5)

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <div className="flex items-baseline justify-between">
        <h2 className="font-bold text-ink">{t('graph.title')}</h2>
        <span className="text-xs text-ink-soft">{t('graph.sub')}</span>
      </div>
      <div className="mt-3 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={curve} margin={{ top: 6, right: 8, bottom: 14, left: -18 }}>
            <CartesianGrid stroke="#ece6db" />
            <XAxis
              dataKey="v"
              type="number"
              domain={[0, maxX]}
              tickCount={7}
              tick={{ fontSize: 11, fill: '#4a4f6b' }}
              label={{ value: t('graph.x'), position: 'insideBottom', offset: -8, fontSize: 11, fill: '#4a4f6b' }}
            />
            <YAxis domain={[0, 14]} ticks={[0, 2, 4, 6, 7, 8, 10, 12, 14]} tick={{ fontSize: 11, fill: '#4a4f6b' }} />
            <ReferenceLine y={7} stroke="#c98b2b" strokeDasharray="4 4" />
            <Tooltip
              formatter={(value) => [Number(value).toFixed(2), 'pH']}
              labelFormatter={(v) => `${Number(v).toFixed(2)} cm³`}
              contentStyle={{ borderRadius: 12, borderColor: '#ddd5c7', fontSize: 12 }}
            />
            <Line type="monotone" dataKey="pH" stroke="#e0607f" strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
