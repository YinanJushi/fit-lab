// The pose model is a big download: say so before it starts, and how far it is while it runs.
import { useT } from '../i18n'
import { MODEL_MB, useModelShare } from './pose'

export function ModelNote() {
  const t = useT(), share = useModelShare()
  if (share === 1) return null
  return (
    <div className="model" role="status">
      <p className="muted">{share === null ? t('cam.size', { n: MODEL_MB }) : t('cam.loading', { p: Math.round(share * 100) })}</p>
      {share !== null && <i style={{ transform: `scaleX(${share})` }} />}
    </div>
  )
}
