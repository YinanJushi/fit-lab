import { CLEAT_SOURCE } from '../engine/cleat'
import { useT, type Key } from '../i18n'

type Grade = 'A' | 'B' | 'S'

// One line per component; full citations live in RESEARCH.md.
const ITEMS: { key: Key; grade: Grade; url: string }[] = [
  { key: 'src.saddle', grade: 'A', url: 'https://doi.org/10.1080/14763141.2018.1556324' },
  { key: 'src.setback', grade: 'A', url: 'https://doi.org/10.1038/s41598-025-09649-w' },
  { key: 'src.cleat', grade: 'B', url: CLEAT_SOURCE },
  { key: 'src.torso', grade: 'B', url: 'https://ace-pt.org/proper-bicycle-sizing/' },
  { key: 'src.shoulder', grade: 'B', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349' },
  { key: 'src.drop', grade: 'A', url: 'https://doi.org/10.1016/j.smhs.2021.02.007' },
  { key: 'src.cockpit', grade: 'S', url: 'https://www.theproscloset.com/blogs/news/whats-the-best-bike-fit-calculator' },
  { key: 'src.bar', grade: 'B', url: 'https://www.competitivecyclist.com/bulletin/how-to-choose-and-set-handlebar-width-and-hood-angle-comfort-and-control-checklist' },
  { key: 'src.tilt', grade: 'B', url: 'https://cyclingweekly.com/fitness/bike-fit/should-you-tilt-your-saddle-heres-how-to-find-the-correct-saddle-angle-for-you' },
  { key: 'src.hoods', grade: 'B', url: 'https://www.myvelofit.com/fit-academy/bicycle-hood-positioning/' },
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
