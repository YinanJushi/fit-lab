// Keep or change, for riders adjusting their own bike: their current set-up against what the model
// gives across ordinary measuring error. Inside that band the advice is to keep it.
import { useMemo } from 'react'
import { cockpitCheck, saddleCheck } from '../engine/owner'
import type { FitInput } from '../engine/types'
import { useT } from '../i18n'
import { useUnits } from './units'

export function OwnerCheck({ input }: { input: FitInput }) {
  const t = useT()
  const u = useUnits()
  const saddle = useMemo(() => saddleCheck(input), [input])
  const cockpit = useMemo(() => cockpitCheck(input), [input])
  if (!saddle && !cockpit) return null
  const deg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}°`
  const cur = input.current!

  const parts: string[] = []
  if (cockpit?.change) {
    const c = cockpit.change
    if (c.stemLength !== cur.stemLength) parts.push(t('own.part.stem', { from: u.len(cur.stemLength!), to: u.len(c.stemLength) }))
    if (c.stemAngle !== cur.stemAngle) parts.push(t(c.stemAngle === -(cur.stemAngle ?? 0) ? 'own.part.flip' : 'own.part.angle', { from: deg(cur.stemAngle!), to: deg(c.stemAngle) }))
    if (c.spacers !== cur.spacers) parts.push(t('own.part.spacers', { from: u.len(cur.spacers!), to: u.len(c.spacers) }))
  }
  const dir: string[] = []
  if (cockpit && cockpit.off.x !== 0) dir.push(t(cockpit.off.x > 0 ? 'own.far' : 'own.near', { n: u.len(Math.abs(cockpit.off.x)) }))
  if (cockpit && cockpit.off.y !== 0) dir.push(t(cockpit.off.y > 0 ? 'own.high' : 'own.low', { n: u.len(Math.abs(cockpit.off.y)) }))

  return (
    <section className="group owner-check">
      <h3>{t('own.title')}</h3>
      <p className="muted small">{t('own.sub')}</p>
      {saddle && (
        <div className={`own-row ${saddle.keep ? 'keep' : 'change'}`}>
          <strong>{t('r.saddleHeight')}</strong>
          <span className="own-verdict">{t(saddle.keep ? 'own.keep' : 'own.change')}</span>
          <p>
            {saddle.keep
              ? t('own.saddle.keep', { now: u.len(saddle.now), lo: u.num(saddle.band[0]), hi: u.len(saddle.band[1]) })
              : t(saddle.off < 0 ? 'own.saddle.low' : 'own.saddle.high', {
                  now: u.len(saddle.now), lo: u.num(saddle.band[0]), hi: u.len(saddle.band[1]), n: u.len(Math.abs(saddle.off)),
                  to: u.len(saddle.now + saddle.step), step: u.len(Math.abs(saddle.step)),
                })}
          </p>
        </div>
      )}
      {cockpit && (
        <div className={`own-row ${cockpit.keep ? 'keep' : cockpit.extreme ? 'limit' : 'change'}`}>
          <strong>{t('own.cockpit')}</strong>
          <span className="own-verdict">{t(cockpit.keep || cockpit.extreme ? 'own.keep' : 'own.change')}</span>
          <p>
            {cockpit.keep
              ? t('own.cockpit.keep')
              : cockpit.extreme
                ? t('own.cockpit.extreme', { dir: dir.join(t('fc.join')) })
                : t('own.cockpit.change', { dir: dir.join(t('fc.join')), parts: parts.join(t('fc.join')) })}
          </p>
        </div>
      )}
      <p className="coords-note">{t('own.how')}</p>
    </section>
  )
}
