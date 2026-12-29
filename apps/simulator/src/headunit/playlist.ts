/** Invented records, with covers simple enough to be drawn here. Some phones leave out the artist, or the cover. */
export type Song = { title: string; artist: string | null; album: string | null; /** Seconds. */ duration: number; cover: string | null }

const cover = (background: string, drawing: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 300 300"><rect width="300" height="300" fill="${background}"/>${drawing}</svg>`,
  )}`

const range = (count: number) => Array.from({ length: count }, (_, i) => i)

const ringRoad = cover(
  '#14171c',
  `<g fill="none" stroke-width="7">${range(9)
    .map(i => `<circle cx="300" cy="300" r="${60 + i * 26}" stroke="${i === 5 ? '#e5532d' : '#d9d4c7'}" opacity="${i === 5 ? 1 : 0.15 + i * 0.07}"/>`)
    .join('')}</g>`,
)

const moonlight = cover(
  '#1b2a49',
  `<circle cx="150" cy="118" r="58" fill="#f0e3c0"/><g fill="#f0e3c0">${range(8)
    .map(i => `<rect x="${150 - 58 + i * 5}" y="${192 + i * 12}" width="${116 - i * 10}" height="${5 - i * 0.5}"/>`)
    .join('')}</g>`,
)

const waves = cover(
  '#e8e2d4',
  range(7)
    .map(i => {
      const y = 96 + i * 32
      const shades = ['#b9d0cc', '#93b8b5', '#6b9c9c', '#478083', '#2c656b', '#1a4b53', '#0f343c']
      return `<path d="M-${i * 22} ${y}q38-30 76 0t76 0 76 0 76 0 76 0 76 0V300H-${i * 22}z" fill="${shades[i]}"/>`
    })
    .join(''),
)

const shapes = cover(
  '#efe9dc',
  '<path d="M0 150A150 150 0 0 1 150 0V150z" fill="#d8412f"/><rect x="150" width="150" height="150" fill="#1d3f72"/><circle cx="225" cy="75" r="42" fill="#efe9dc"/>' +
    '<path d="M0 300V150L150 300z" fill="#20201f"/><path d="M150 150H300A150 150 0 0 1 150 300z" fill="#e9b330"/>',
)

const dust = cover(
  '#5a1f2b',
  `<g fill="#f2b987">${range(49)
    .map(i => {
      const [x, y] = [i % 7, Math.floor(i / 7)]
      const size = Math.max(2.5, 18 - Math.hypot(x - 4, y - 2.4) * 3.6)
      return `<circle cx="${36 + x * 38}" cy="${36 + y * 38}" r="${size.toFixed(1)}"/>`
    })
    .join('')}</g>`,
)

const awning = cover(
  '#f6efe2',
  `<g fill="#2f6f5e">${range(5)
    .map(i => `<path d="M${i * 60} 0h30v196a15 15 0 0 1-30 0z"/>`)
    .join('')}</g><g fill="#e7d9bd">${range(5)
    .map(i => `<path d="M${30 + i * 60} 0h30v196a15 15 0 0 1-30 0z"/>`)
    .join('')}</g><circle cx="222" cy="252" r="20" fill="#e2694a"/>`,
)

const tape = cover(
  '#c9ccd0',
  '<rect x="40" y="82" width="220" height="136" rx="10" fill="#2c3036"/><rect x="58" y="98" width="184" height="62" rx="4" fill="#ece7da"/>' +
    '<g fill="none" stroke="#2c3036" stroke-width="7"><circle cx="106" cy="129" r="16"/><circle cx="194" cy="129" r="16"/></g><path d="M96 218l10-34h88l10 34z" fill="#565c65"/>',
)

export const playlist: readonly Song[] = [
  { title: 'Périphérique nord', artist: 'Les Feux Arrière', album: 'Heures creuses', duration: 227, cover: ringRoad },
  { title: 'Minuit à Bercy', artist: 'Halogène', album: 'Lune basse', duration: 254, cover: moonlight },
  { title: 'Moteur froid (démo)', artist: 'Les Feux Arrière', album: 'Répétitions', duration: 176, cover: null },
  { title: 'Sel marin', artist: 'Ondine Carrel', album: 'Sept marées', duration: 198, cover: waves },
  { title: 'Piste 07', artist: null, album: null, duration: 205, cover: tape },
  { title: 'Angle droit', artist: 'Quatuor Mobile', album: 'Géométrie variable', duration: 163, cover: shapes },
  { title: 'La poussière et l’or, seconde partie', artist: 'Maison Vésuve', album: 'Cendres claires', duration: 291, cover: dust },
  { title: 'Rideau vert', artist: 'Café Lointain', album: 'Terrasses', duration: 142, cover: awning },
]
