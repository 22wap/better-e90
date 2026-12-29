import type { Pace } from '../pace'
import './results.css'

export type Outcome = { phases: { name: string; pace: Pace }[]; /** ms */ mounted: number; revealed: number; /** MB, null when the browser does not tell. */ heap: { start: number | null; end: number | null } }

const number = (value: number, decimals = 0) => value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

function graphicsChip() {
  const gl = document.createElement('canvas').getContext('webgl2')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  const name = gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) as string | undefined
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return name ?? 'inconnue'
}

function browser() {
  const agent = navigator.userAgent
  const version = agent.match(/Chrome\/([\d.]+)/)?.[1] ?? 'inconnu'
  const android = agent.match(/Android ([\d.]+)/)?.[1]
  return `${agent.includes('; wv)') ? 'WebView' : 'Chrome'} ${version}${android ? `, Android ${android}` : ''}`
}

function element(tag: string, className: string, ...children: (Node | string)[]) {
  const made = document.createElement(tag)
  made.className = className
  made.append(...children)
  return made
}

/** Covers the screen with what was measured, to be read from the seat or photographed. */
export function showResults({ phases, mounted, revealed, heap }: Outcome) {
  const total = (pick: (pace: Pace) => number) => phases.reduce((sum, { pace }) => sum + pick(pace), 0)
  const missedShare = (missed: number, ready: number) => (100 * missed) / (missed + ready)
  const fact = (label: string, value: string) => element('div', 'fact', element('dt', '', label), element('dd', '', value))
  const memory = heap.start === null || heap.end === null ? 'non donnée' : `${number(heap.start)} → ${number(heap.end)} Mo`

  const rows = phases.map(({ name, pace }) => {
    const missed = missedShare(pace.missed, pace.ready)
    const cells = [
      number(pace.ready / pace.elapsed),
      `${number(missed, 1)} %`,
      `${number(pace.gap)} ms`,
      pace.longest ? `${number(pace.longest)} ms` : '–',
      pace.answer === null ? '' : `${number(pace.answer)} ms`,
    ]
    return element('tr', missed >= 5 ? 'poor' : '', element('th', '', name), ...cells.map(cell => element('td', '', cell)))
  })
  const heading = ['', 'images/s', 'manquées', 'plus long trou', 'plus longue tâche', 'réponse']

  document.body.append(
    element(
      'main',
      'trial-results',
      element(
        'section',
        '',
        element('p', 'headline', number(total(pace => pace.ready) / total(pace => pace.elapsed)), element('span', '', 'images/s')),
        element('p', 'missed', `${number(missedShare(total(pace => pace.missed), total(pace => pace.ready)), 1)} % manquées`),
        element(
          'dl',
          '',
          fact('Première image', `${number(mounted / 1000, 1)} s`),
          fact('Fin de l’animation', `${number(revealed / 1000, 1)} s`),
          fact('Mémoire des scripts', memory),
          fact('Navigateur', browser()),
          fact('Puce graphique', graphicsChip()),
          fact('Écran', `${innerWidth} × ${innerHeight}, densité ${number(devicePixelRatio, 2)}`),
        ),
      ),
      element('table', '', element('tr', '', ...heading.map(text => element('th', '', text))), ...rows),
    ),
  )
}
