// "Rode it — what hurts?" The feedback step a real fit has: tick what you feel after a ride and
// get the first thing to change, one change at a time.
import { useState } from 'react'
import { adviceFor, conflicting, SOURCE_URL, SYMPTOMS, type Symptom } from '../engine/symptoms'
import { useT, type Key } from '../i18n'

export function Symptoms() {
  const t = useT()
  const [picked, setPicked] = useState<Symptom[]>([])
  const toggle = (s: Symptom) => setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))
  const rules = adviceFor(picked)
  return (
    <section className="symptoms group">
      <h3>{t('sym.title')}</h3>
      <p className="muted">{t('sym.sub')}</p>
      <div className="chips" role="group" aria-label={t('sym.title')}>
        {SYMPTOMS.map((r) => (
          <button key={r.symptom} className={`chip ${picked.includes(r.symptom) ? 'on' : ''}`} aria-pressed={picked.includes(r.symptom)} onClick={() => toggle(r.symptom)}>
            {t(`sym.${r.symptom}` as Key)}
          </button>
        ))}
      </div>
      {conflicting(picked) && <p className="sym-conflict">{t('sym.conflict')}</p>}
      {rules.map((r) => (
        <div key={r.symptom} className="sym-card">
          <strong>{t(`sym.${r.symptom}` as Key)}</strong>
          <ol>
            {r.fixes.map((f, i) => (
              <li key={f}>
                {i === 0 && <span className="sym-first">{t('sym.first')}</span>}
                {t(`fix.${f}` as Key)}
              </li>
            ))}
          </ol>
          <small>
            <span className="grade g-B">{t('src.grade.B')}</span>{' '}
            {t('sym.source')}{' '}
            {r.sources.map((s, i) => (
              <span key={s}>
                {i > 0 && ', '}
                <a href={SOURCE_URL[s]} target="_blank" rel="noopener noreferrer">{t(`symsrc.${s}` as Key)}</a>
              </span>
            ))}
          </small>
        </div>
      ))}
      {rules.length > 0 && <p className="sym-rule">{t('sym.rule')}</p>}
    </section>
  )
}
