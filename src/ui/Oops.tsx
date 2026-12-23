// Something went wrong while drawing the page: say so and offer the way out, instead of a blank screen. The usual
// cause is a page left open since before an update, asking for a file that is no longer there: a reload cures it.
import { Component, type ReactNode } from 'react'
import { makeT } from '../i18n'
import { clearAll, read } from './storage'

const KEY = 'fitlab.v1'
const lang = () => {
  const l = (read(KEY) as { lang?: unknown } | undefined)?.lang
  return l === 'zh' || l === 'en' ? l : /^zh/i.test(navigator.language) ? 'zh' : 'en'
}

export class Oops extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })

  render() {
    if (!this.state.broken) return this.props.children
    const t = makeT(lang())
    return (
      <main className="screen plain">
        <div className="wrap oops" role="alert">
          <h2>{t('oops')}</h2>
          <p className="muted">{t('oops.d')}</p>
          <button className="primary" onClick={() => window.location.reload()}>{t('oops.reload')}</button>
          <button className="link" onClick={() => { if (window.confirm(t('data.clear.confirm'))) { clearAll(); window.location.reload() } }}>{t('data.clear')}</button>
        </div>
      </main>
    )
  }
}
