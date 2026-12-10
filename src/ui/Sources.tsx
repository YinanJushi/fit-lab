import { useT, type Key } from '../i18n'

type Grade = 'A' | 'B' | 'S'

// One line per component; full citations live in RESEARCH.md.
const ITEMS: { key: Key; grade: Grade; url: string }[] = [
  { key: 'src.saddle', grade: 'A', url: 'https://www.researchgate.net/publication/242268296_Comparing_methods_for_setting_saddle_height_in_trained_cyclists' },
  { key: 'src.setback', grade: 'B', url: 'https://www.cyclingweekly.com/fitness/bike-fit/just-how-important-is-saddle-setback-plus-how-to-tell-if-yours-is-too-far-forwards-or-backwards' },
  { key: 'src.torso', grade: 'B', url: 'https://ace-pt.org/proper-bicycle-sizing/' },
  { key: 'src.shoulder', grade: 'B', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349' },
  { key: 'src.drop', grade: 'B', url: 'https://www.researchgate.net/publication/349871968_Anthropometrics_flexibility_and_training_history_as_determinants_for_bicycle_configuration' },
  { key: 'src.cockpit', grade: 'S', url: 'https://www.theproscloset.com/blogs/news/whats-the-best-bike-fit-calculator' },
  { key: 'src.bar', grade: 'B', url: 'https://www.competitivecyclist.com/bulletin/how-to-choose-and-set-handlebar-width-and-hood-angle-comfort-and-control-checklist' },
  { key: 'src.crank', grade: 'A', url: 'https://doi.org/10.1080/02640414.2024.2394752' },
]

const REPO_RESEARCH = 'https://github.com/YinanJushi/fit-lab/blob/main/RESEARCH.md'

export function Sources() {
  const t = useT()
  return (
    <details className="sources">
      <summary>
        {t('src.title')}
        <small>{t('src.sub')}</small>
      </summary>
      <ul>
        {ITEMS.map((it) => (
          <li key={it.key}>
            <span className={`grade g-${it.grade}`}>{t(`src.grade.${it.grade}` as Key)}</span>
            <a href={it.url} target="_blank" rel="noopener noreferrer">{t(it.key)}</a>
          </li>
        ))}
      </ul>
      <a className="more" href={REPO_RESEARCH} target="_blank" rel="noopener noreferrer">{t('src.more')}</a>
    </details>
  )
}
