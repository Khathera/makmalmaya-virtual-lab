import { useT } from '../../i18n/useLang'
import { GH_DAYS, GH_START, GH_TARGET, type GhProblem } from '../../sim/photo'
import { usePhoto } from '../../store/photo'
import Icon from '../Icon'
import { LumiFace } from './PhotoZoom'

const PROBLEM_ICON: Record<GhProblem, string> = { dry: '🏜️', rot: '💧', scorch: '🔥', dark: '🌑', hot: '🥵', cold: '🥶' }

/** Level 5: grow the best plant in 7 days. Choose the sunlight, water, CO₂ and temperature. */
export function Greenhouse() {
  const t = useT()
  const gh = usePhoto((s) => s.gh)
  const open = usePhoto((s) => s.openGreenhouse)
  const setGh = usePhoto((s) => s.setGh)
  const grow = usePhoto((s) => s.growGh)
  if (!gh.open) return null
  const g = gh.settings
  const busy = gh.running
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#0d2a18]/55 p-2 sm:p-3" role="dialog" aria-modal="true" aria-label={t('ps.gh.title')}>
      <div className="relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] bg-[#f4fbf2] shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[#cfe6c9] px-4 py-3">
          <h3 className="text-lg font-bold text-ink">🏡 {t('ps.gh.title')}</h3>
          <span className="rounded-full bg-[#fff4cf] px-3 py-1 text-sm font-bold text-ink">
            🎯 {t('ps.gh.goal').replace('{n}', String(GH_TARGET))}
          </span>
          <button onClick={() => open(false)} aria-label={t('lab.restart.no')} className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-white text-ink ring-1 ring-[#cfe6c9]">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3 md:grid-cols-[1.2fr_1fr]">
          <div className="mx-auto w-full max-w-[300px] md:max-w-none">
            <Scene />
          </div>
          <div className="space-y-2.5">
            <Control icon="☀️" label={t('ps.gh.light')} value={`${g.light} %`}>
              <input type="range" min={0} max={100} step={10} value={g.light} disabled={busy} onChange={(e) => setGh({ light: Number(e.target.value) })} className="w-full accent-[#ffb703]" aria-label={t('ps.gh.light')} />
              <div className="flex justify-between text-[11px] text-ink-soft">
                <span>{t('ps.gh.shade')}</span>
                <span>{t('ps.gh.fullSun')}</span>
              </div>
            </Control>
            <Control icon="💧" label={t('ps.gh.water')} value={t('ps.gh.cups').replace('{n}', String(g.water))}>
              <div className="flex gap-1.5">
                {[0, 1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    disabled={busy}
                    onClick={() => setGh({ water: n })}
                    aria-pressed={g.water === n}
                    className={`h-10 flex-1 rounded-xl text-sm font-bold ${g.water === n ? 'bg-[#2a7fd0] text-white' : 'bg-white text-ink ring-1 ring-line'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </Control>
            <Control icon="🫧" label="CO₂" value={t(`ps.gh.co2.${g.co2}`)}>
              <div className="flex gap-1.5">
                {(['normal', 'extra'] as const).map((c) => (
                  <button
                    key={c}
                    disabled={busy}
                    onClick={() => setGh({ co2: c })}
                    aria-pressed={g.co2 === c}
                    className={`h-10 flex-1 rounded-xl text-sm font-bold ${g.co2 === c ? 'bg-[#1f6b35] text-white' : 'bg-white text-ink ring-1 ring-line'}`}
                  >
                    {t(`ps.gh.co2.${c}`)}
                  </button>
                ))}
              </div>
            </Control>
            <Control icon="🌡️" label={t('ps.gh.temp')} value={`${g.temp} °C`}>
              <input type="range" min={10} max={45} step={5} value={g.temp} disabled={busy} onChange={(e) => setGh({ temp: Number(e.target.value) })} className="w-full accent-[#e63946]" aria-label={t('ps.gh.temp')} />
            </Control>
            <button onClick={grow} disabled={busy} className="h-12 w-full rounded-full bg-[#1f8a5b] text-base font-bold text-white disabled:opacity-50">
              {busy ? `⏩ ${t('ps.gh.day')} ${gh.day} / ${GH_DAYS}` : `▶ ${t('ps.gh.grow')}`}
            </button>
            <Result />
          </div>
        </div>
      </div>
    </div>
  )
}

function Control({ icon, label, value, children }: { icon: string; label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-[#cfe6c9]">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-ink">
          {icon} {label}
        </span>
        <span className="text-sm font-semibold text-ink-soft tabular-nums">{value}</span>
      </div>
      {children}
    </div>
  )
}

function Result() {
  const t = useT()
  const gh = usePhoto((s) => s.gh)
  const r = gh.result
  if (!r) {
    return (
      <div className="flex items-start gap-2">
        <LumiFace className="h-9 w-12 shrink-0" />
        <p className="rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm">{t('ps.gh.intro')}</p>
      </div>
    )
  }
  return (
    <div className={`ika-pop rounded-3xl p-3 ring-2 ${r.win ? 'bg-[#e6f9ef] ring-[#2fbf71]' : 'bg-[#fff7e6] ring-[#ffb703]'}`}>
      <p className="text-base font-bold text-ink">
        {r.win ? `🏅 ${t('ps.gh.win')}` : t('ps.gh.tryAgain')} · 🌱 {r.height} cm
      </p>
      {r.problems.length > 0 ? (
        <ul className="mt-1.5 space-y-1 text-sm text-ink">
          {r.problems.map((p) => (
            <li key={p}>
              {PROBLEM_ICON[p]} {t(`ps.gh.p.${p}`)}
            </li>
          ))}
        </ul>
      ) : (
        !r.win && <p className="mt-1 text-sm text-ink">{t('ps.gh.short').replace('{n}', String(GH_TARGET))}</p>
      )}
      {r.win && <p className="mt-1 text-sm text-ink">{t('ps.gh.winBody')}</p>}
    </div>
  )
}

/* ---------- the greenhouse picture ---------- */

function Scene() {
  const t = useT()
  const gh = usePhoto((s) => s.gh)
  const g = gh.settings
  const p = gh.problems
  const has = (k: GhProblem) => p.includes(k)
  // plant looks
  const leaf = has('rot') ? '#e3cf4f' : has('dry') ? '#b9a45a' : has('dark') ? '#a9cf8f' : '#3fae4f'
  const droop = has('dry') ? 35 : has('hot') ? 15 : 0
  const px = 180
  const groundY = 300
  const cm = 7 // px per cm
  const h = gh.height * cm
  const nLeaves = Math.max(1, Math.floor(gh.height / 3))
  const night = gh.running && gh.day % 2 === 1
  return (
    <svg viewBox="0 0 360 380" className="block aspect-[360/380] w-full rounded-3xl bg-white ring-1 ring-[#cfe6c9]" role="img" aria-label={t('ps.gh.title')}>
      <defs>
        <linearGradient id="ghSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={night ? '#2d3a66' : '#8fd3ff'} />
          <stop offset="100%" stopColor={night ? '#55649a' : '#e4f6ff'} />
        </linearGradient>
      </defs>
      <rect width="360" height="380" fill="url(#ghSky)" />
      {/* the sun: stronger with more sunlight */}
      {!night && (
        <g transform="translate(300 52)" opacity={0.35 + (g.light / 100) * 0.65}>
          {Array.from({ length: 10 }, (_, i) => (
            <line key={i} x1="0" y1="0" x2={Math.cos((i / 10) * Math.PI * 2) * (26 + g.light / 6)} y2={Math.sin((i / 10) * Math.PI * 2) * (26 + g.light / 6)} stroke="#ffd23f" strokeWidth="4" strokeLinecap="round" />
          ))}
          <circle r="20" fill="#ffe066" />
        </g>
      )}
      {night && <circle cx="300" cy="52" r="16" fill="#f4f1d0" />}
      {/* the greenhouse frame, and its shade cloth */}
      <path d="M20 330 L20 130 L180 60 L340 130 L340 330 Z" fill="#ffffff" fillOpacity="0.25" stroke="#c9ccd2" strokeWidth="5" />
      <line x1="180" y1="60" x2="180" y2="330" stroke="#c9ccd2" strokeWidth="3" />
      <path d="M20 130 L180 60 L340 130 Z" fill="#1f2547" opacity={((100 - g.light) / 100) * 0.55} />
      {/* the ground */}
      <rect x="0" y="330" width="360" height="50" fill="#7cc36a" />
      {/* the thermometer and CO₂ */}
      <g transform="translate(44 160)">
        <rect x="-5" y="0" width="10" height="90" rx="5" fill="#fff" stroke="#c9ccd2" strokeWidth="2" />
        <rect x="-2.5" y={90 - (g.temp / 50) * 85} width="5" height={(g.temp / 50) * 85} fill="#e63946" />
        <circle cy="95" r="8" fill="#e63946" />
        <text x="0" y="-8" fontSize="12" fontWeight="800" fill="#1f2547" textAnchor="middle">
          {g.temp}°C
        </text>
      </g>
      {g.co2 === 'extra' && (
        <g transform="translate(300 250)">
          <rect x="-14" y="0" width="28" height="60" rx="8" fill="#c9ccd2" />
          <text x="0" y="36" fontSize="11" fontWeight="800" fill="#1f2547" textAnchor="middle">
            CO₂
          </text>
          {[0, 1, 2].map((i) => (
            <circle key={i} cx={-10 + i * 10} cy={-10 - i * 8} r="4" fill="#5c6470" opacity="0.5" />
          ))}
        </g>
      )}
      {/* height ruler with the goal line */}
      <g transform={`translate(250 ${groundY})`}>
        <line x1="0" y1="0" x2="0" y2={-30 * cm} stroke="#1f2547" strokeWidth="2" />
        {[0, 5, 10, 15, 20, 25, 30].map((v) => (
          <g key={v}>
            <line x1="0" x2="8" y1={-v * cm} y2={-v * cm} stroke="#1f2547" strokeWidth="1.5" />
            <text x="12" y={-v * cm + 4} fontSize="10" fill="#1f2547">
              {v}
            </text>
          </g>
        ))}
        <line x1={-90} x2="30" y1={-GH_TARGET * cm} y2={-GH_TARGET * cm} stroke="#ff8a3d" strokeWidth="2" strokeDasharray="5 4" />
        <text x="-88" y={-GH_TARGET * cm - 5} fontSize="11" fontWeight="800" fill="#ff8a3d">
          🎯 {GH_TARGET} cm
        </text>
      </g>
      {/* the plant */}
      <rect x={px - 2.5} y={groundY - h} width="5" height={h} rx="2" fill={has('dark') ? '#b5d39b' : '#2f8a3c'} />
      {Array.from({ length: nLeaves }, (_, i) => {
        const y = groundY - 14 - i * ((h - 18) / Math.max(1, nLeaves - 1 || 1))
        const side = i % 2 ? 1 : -1
        return (
          <g key={i} transform={`translate(${px} ${y}) rotate(${side * (20 + droop)})`}>
            <path d={`M0 0 Q ${side * 22} -14 ${side * 40} 0 Q ${side * 22} 10 0 0`} fill={leaf} stroke="#1f6b35" strokeWidth="1.5" />
            {has('scorch') && <circle cx={side * 32} cy="-1" r="4" fill="#8a5a2b" />}
          </g>
        )
      })}
      {gh.height >= 8 && !has('dark') && !has('dry') && !has('rot') && <circle cx={px} cy={groundY - h - 4} r="6" fill="#ff8fa3" />}
      {/* the pot, cut open to show the roots */}
      <path d={`M${px - 38} ${groundY} L${px + 38} ${groundY} L${px + 30} ${groundY + 44} L${px - 30} ${groundY + 44} Z`} fill="#c9713b" />
      <path d={`M${px - 34} ${groundY + 3} L${px + 34} ${groundY + 3} L${px + 28} ${groundY + 40} L${px - 28} ${groundY + 40} Z`} fill={has('rot') ? '#4a3b2a' : has('dry') ? '#c8a87a' : '#6b4a2b'} />
      {[-18, -8, 4, 14].map((dx, i) => (
        <path key={i} d={`M${px} ${groundY + 4} q ${dx} 12 ${dx * 1.4} ${22 + (i % 2) * 8}`} stroke={has('rot') ? '#2b1d10' : '#f1e2c6'} strokeWidth="2" fill="none" />
      ))}
      {has('rot') && <ellipse cx={px} cy={groundY + 6} rx="30" ry="4" fill="#5fb8ef" opacity="0.6" />}
      {/* the day counter */}
      <rect x="12" y="12" width="96" height="30" rx="15" fill="#ffffff" opacity="0.9" />
      <text x="60" y="32" fontSize="13" fontWeight="800" fill="#1f2547" textAnchor="middle">
        {night ? '🌙' : '☀️'} {t('ps.gh.day')} {gh.day}/{GH_DAYS}
      </text>
      <text x={px} y={groundY + 62} fontSize="12" fontWeight="800" fill="#1f2547" textAnchor="middle">
        🌱 {gh.height.toFixed(1)} cm {gh.height === GH_START && !gh.running ? '' : ''}
      </text>
    </svg>
  )
}
