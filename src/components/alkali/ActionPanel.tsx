import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { LIMITS, useAlkali, type MetalId } from '../../store/alkali'
import { AK_STEPS, useAkCurrentStep } from './AlkaliGuide'
import { unlockAudio } from '../../sim/sound'
import type { ReactionResult } from '../../sim/alkali'

const METALS: { id: MetalId; key: string }[] = [
  { id: 'Li', key: 'ak.metal.Li' },
  { id: 'Na', key: 'ak.metal.Na' },
  { id: 'K', key: 'ak.metal.K' },
]

const btn =
  'min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-white enabled:hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-35'
const btnSoft =
  'min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line enabled:hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-35'

/** A step card. `active` = the one the guide points at; it is highlighted, but any possible step can be done. */
function Card({
  n,
  title,
  done,
  active,
  children,
}: {
  n: number
  title: string
  done: boolean
  active: boolean
  children: React.ReactNode
}) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    // on desktop the panel scrolls by itself, so keep the suggested step in view
    if (active && ref.current && window.matchMedia('(min-width: 768px)').matches) {
      ref.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [active])
  return (
    <li
      ref={ref}
      className={`rounded-2xl p-3 ring-1 ${
        active ? 'bg-butter/30 ring-2 ring-gold' : done ? 'bg-mint/25 ring-mint' : 'bg-paper ring-line'
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="font-pen text-2xl leading-none font-bold text-gold">{done ? '✓' : n}</span>
        <p className="pt-0.5 text-sm font-semibold text-ink">{title}</p>
      </div>
      <div className="mt-2.5">{children}</div>
    </li>
  )
}

function Slider({
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
  disabled,
  hint,
}: {
  label: string
  value: number | null
  unit: string
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  disabled?: boolean
  hint?: string
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-xs font-semibold text-ink-soft">
        {label}
        <span className="font-pen text-xl text-ink">{value === null ? '—' : `${value} ${unit}`}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value ?? min}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-[#1f2547] disabled:opacity-40"
      />
      {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
    </label>
  )
}

function sizeWord(mm: number) {
  return mm <= 3 ? 'rice' : mm <= 6 ? 'pea' : 'big'
}

/** What the student saw, written like an observation in a lab book. */
function Observation({ r, metal }: { r?: ReactionResult; metal?: MetalId }) {
  const t = useT()
  if (!r || !metal) return null
  const lines = [
    r.melted ? t('ak.obs.melted') : t('ak.obs.notMelted'),
    t(`ak.obs.move.${r.movement}`),
    t(`ak.obs.sound.${r.sound}`),
    r.flame === 'lilac' ? t('ak.obs.flame.lilac') : r.flame === 'yellow' ? t('ak.obs.flame.yellow') : t('ak.obs.flame.none'),
    r.exploded ? t('ak.obs.exploded') : t('ak.obs.gone'),
  ]
  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">
        {t('ak.obs.title')} · {t(`ak.metal.${metal}`)}
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink">
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </div>
  )
}

export default function ActionPanel() {
  const t = useT()
  const s = useAlkali()
  const current = useAkCurrentStep()
  const is = (k: (typeof AK_STEPS)[number]) => AK_STEPS[current] === k && !s.reacting

  // the student's own choices before they press the button
  // nothing is pre-set: the student chooses every value
  const [vol, setVol] = useState<number | null>(null)
  const [temp, setTemp] = useState<number | null>(null)
  const [size, setSize] = useState<number | null>(null)

  const inWater = s.stage === 'dropped'
  const busyPiece = s.stage !== 'none' && s.stage !== 'inBottle' && !inWater
  const canDrop = (s.stage === 'cut' || s.stage === 'dried') && s.volumeL > 0

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <h2 className="font-bold text-ink">{t('ak.panel.title')}</h2>
      <p className="mt-1 text-sm text-ink-soft">{t('ak.panel.sub')}</p>

      <ol className="mt-4 space-y-3">
        {/* 1. Goggles */}
        <Card n={1} title={t('ak.guide.goggles')} done={s.goggles} active={is('goggles')}>
          <button onClick={s.toggleGoggles} className={s.goggles ? btnSoft : btn}>
            {s.goggles ? t('ak.goggles.off') : t('ak.goggles.on')}
          </button>
        </Card>

        {/* 2. Water: student chooses the volume and temperature */}
        <Card n={2} title={t('ak.guide.water')} done={s.volumeL > 0} active={is('water')}>
          <div className="space-y-3">
            <Slider
              label={t('ak.water.volume')}
              value={vol}
              unit="L"
              {...LIMITS.volumeL}
              onChange={setVol}
              disabled={inWater}
            />
            <Slider
              label={t('ak.water.temp')}
              value={temp}
              unit="°C"
              {...LIMITS.tempC}
              onChange={setTemp}
              disabled={inWater}
              hint={temp !== null && temp > 40 ? t('ak.water.hotHint') : t('ak.water.roomHint')}
            />
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => vol !== null && temp !== null && s.fillTrough(vol, temp)}
                disabled={inWater || vol === null || temp === null}
                className={btn}
              >
                {s.volumeL > 0 ? t('ak.water.refill') : t('ak.water.fill')}
              </button>
              {s.volumeL > 0 && (
                <button onClick={s.emptyTrough} disabled={inWater} className={btnSoft}>
                  {t('ak.water.empty')}
                </button>
              )}
            </div>
            {inWater && <p className="text-xs text-ink-soft">{t('ak.water.locked')}</p>}
          </div>
        </Card>

        {/* 3. Pick a metal */}
        <Card n={3} title={t('ak.guide.pick')} done={s.stage !== 'none'} active={is('pick')}>
          <div className="grid grid-cols-3 gap-2">
            {METALS.map((m) => (
              <button
                key={m.id}
                onClick={() => s.pickMetal(m.id)}
                disabled={busyPiece || inWater}
                aria-pressed={s.metal === m.id}
                className={`min-h-14 rounded-2xl px-2 text-sm font-semibold ring-1 disabled:cursor-not-allowed disabled:opacity-35 ${
                  s.metal === m.id ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line enabled:hover:bg-paper-2'
                }`}
              >
                <span className="block text-lg leading-tight font-bold">{m.id}</span>
                <span className="block text-xs">{t(m.key)}</span>
              </button>
            ))}
          </div>
        </Card>

        {/* 4. Take it out of the oil: forceps or bare hand */}
        <Card n={4} title={t('ak.guide.takeOut')} done={['onTile', 'cut', 'dried', 'dropped'].includes(s.stage)} active={is('takeOut')}>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => s.takeOut('forceps')} disabled={s.stage !== 'inBottle'} className={btn}>
              {t('ak.take.forceps')}
            </button>
            <button onClick={() => s.takeOut('hand')} disabled={s.stage !== 'inBottle'} className={btnSoft}>
              {t('ak.take.hand')}
            </button>
          </div>
        </Card>

        {/* 5. Cut a piece: student chooses the size */}
        <Card n={5} title={t('ak.guide.cut')} done={['cut', 'dried', 'dropped'].includes(s.stage)} active={is('cut')}>
          <div className="space-y-3">
            <Slider
              label={t('ak.cut.size')}
              value={size}
              unit="mm"
              {...LIMITS.sizeMm}
              onChange={setSize}
              disabled={s.stage !== 'onTile'}
              hint={size === null ? t('ak.choose') : t(`ak.cut.size.${sizeWord(size)}`)}
            />
            <button
              onClick={() => size !== null && s.cutPiece(size)}
              disabled={s.stage !== 'onTile' || size === null}
              className={btn}
            >
              {t('ak.cut.btn')}
            </button>
          </div>
        </Card>

        {/* 6. Dry off the oil */}
        <Card n={6} title={t('ak.guide.dry')} done={s.stage === 'dried' || (inWater && !!s.trials.at(-1)?.dried)} active={is('dry')}>
          <button onClick={s.dryPiece} disabled={s.stage !== 'cut'} className={btn}>
            {t('ak.dry.btn')}
          </button>
        </Card>

        {/* 7. Drop it into the water */}
        <Card n={7} title={t('ak.guide.drop')} done={inWater} active={is('drop')}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                unlockAudio()
                s.dropPiece()
              }}
              disabled={!canDrop}
              className={btn}
            >
              {t('ak.drop.btn')}
            </button>
            {(s.stage === 'cut' || s.stage === 'dried') && s.volumeL <= 0 && (
              <span className="text-xs text-ink-soft">{t('ak.drop.noWater')}</span>
            )}
          </div>
          {inWater && (
            <div className="mt-3 rounded-xl bg-white p-3 ring-1 ring-line">
              {s.reacting ? (
                <p className="font-pen text-xl text-[#24408e]">{t('ak.react.watch')}</p>
              ) : (
                <Observation r={s.trials.at(-1)?.result} metal={s.trials.at(-1)?.metal} />
              )}
              <button onClick={s.nextMetal} disabled={s.reacting} className={`${btn} mt-2`}>
                {t('ak.next.btn')}
              </button>
            </div>
          )}
        </Card>
        {/* 8. Test the water with red litmus */}
        <Card n={8} title={t('ak.guide.litmus')} done={inWater && !!s.trials.at(-1)?.litmus} active={is('litmus')}>
          <button onClick={s.testLitmus} disabled={s.reacting || s.volumeL <= 0 || !!s.held} className={btn}>
            {t('ak.litmus.btn')}
          </button>
          {s.lastLitmus && (
            <p className="mt-2 text-sm text-ink">
              {s.lastLitmus.color === 'blue' ? t('ak.litmus.blue') : t('ak.litmus.red')}
            </p>
          )}
        </Card>
      </ol>

      {s.trials.length > 0 && (
        <button onClick={s.resetAll} disabled={s.reacting} className="mt-4 text-sm font-semibold text-ink-soft underline hover:text-ink">
          {t('ak.reset')}
        </button>
      )}
    </div>
  )
}
