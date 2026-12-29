/** One phase. The figures a phase does not have are left out. */
export type Row = { phase: string } & { [K in FigureName]?: number }

export type Result = {
  name: string
  date: string
  slowdown: number
  /** ms */
  mounted: number
  revealed: number
  assets: { file: string; size: number; packed: number }[]
  /** Median of the passes. */
  rows: Row[]
  /** Between the lowest and the highest pass, same order as `rows`. Missing from the first files. */
  spread?: Row[]
  passes?: number
  /** Processes for each core of this machine before the first pass. */
  load?: number
  code?: string
}

/**
 * `floor` and `share`: a difference smaller than both the floor and that share of the old value is noise, whatever the passes say.
 * They come from two runs on the same code. Without them a figure is shown and never judged: more pictures is neither good nor bad.
 */
const figures = {
  busy: { label: 'fil principal', unit: '%', floor: 4, share: 0.2 },
  script: { label: 'dont scripts', unit: '%', floor: 3, share: 0.25 },
  layout: { label: 'dont mise en page', unit: '%', floor: 3, share: 0.3 },
  map: { label: 'images carte', unit: '/s' },
  car: { label: 'images voiture', unit: '/s' },
  draws: { label: 'tracés', unit: '/image', floor: 4, share: 0.05 },
  triangles: { label: 'triangles', unit: 'k/image', floor: 5, share: 0.05 },
  mapDraws: { label: 'carte, tracés', unit: '/image', floor: 4, share: 0.05 },
  mapTriangles: { label: 'carte, triangles', unit: 'k/image', floor: 5, share: 0.05 },
  carDraws: { label: 'voiture, tracés', unit: '/image', floor: 4, share: 0.05 },
  carTriangles: { label: 'voiture, triangles', unit: 'k/image', floor: 5, share: 0.05 },
  uploads: { label: 'envois', unit: '/image', floor: 3, share: 0.25 },
  missed: { label: 'images manquées', unit: '%', floor: 6, share: 0.25 },
  gap: { label: 'plus long trou', unit: 'ms', floor: 80, share: 0.4 },
  late: { label: 'tâches > 50 ms', unit: '' },
  longest: { label: 'la plus longue', unit: 'ms', floor: 80, share: 0.4 },
  answer: { label: 'réponse', unit: 'ms', floor: 48, share: 0.4 },
  heap: { label: 'mémoire', unit: 'Mo' },
  kept: { label: 'mémoire gardée', unit: 'Mo', floor: 2, share: 0.1 },
  nodes: { label: 'éléments', unit: '', floor: 100, share: 0.1 },
  held: { label: 'tampons et textures', unit: '', floor: 20, share: 0.1 },
} satisfies Record<string, { label: string; unit: string; floor?: number; share?: number }>
type FigureName = keyof typeof figures
const sections: Record<string, FigureName[]> = {
  Travail: ['busy', 'script', 'layout', 'heap', 'map', 'car'],
  Images: ['draws', 'triangles', 'uploads', 'mapDraws', 'mapTriangles', 'carDraws', 'carTriangles'],
  Fluidité: ['missed', 'gap', 'late', 'longest', 'answer'],
  Mémoire: ['kept', 'nodes', 'held'],
}
const mixed = new Set<FigureName>(['draws', 'triangles', 'uploads'])
/** Worth nothing on a machine that others keep busy. */
const timed = new Set<FigureName>(['busy', 'script', 'layout', 'missed', 'gap', 'longest', 'answer'])
const BUSY_MACHINE = 0.5

/** An average over the map and the car together only says something when one of them was alone, and over more than a few pictures. */
function worthJudging(name: FigureName, ...rows: Row[]) {
  // Told canvas by canvas instead.
  if (name !== 'uploads' && (['mapDraws', 'carDraws'] as const).some(own => rows.every(row => row[own] !== undefined))) return false
  return (['map', 'car'] as const).some(canvas => rows.every(row => row[canvas]! >= 3 && row[canvas]! > 0.95 * (row.map! + row.car!)))
}

const sorted = (values: number[]) => values.toSorted((a, b) => a - b)
export function median(values: number[]) {
  const ordered = sorted(values)
  const middle = ordered.length >> 1
  return ordered.length % 2 ? ordered[middle]! : (ordered[middle - 1]! + ordered[middle]!) / 2
}

/** One row per phase, out of the same phase in each pass. */
export function merge(passes: Row[][], how: (values: number[]) => number): Row[] {
  return passes[0]!.map(({ phase, ...first }) => {
    const same = passes.flatMap(rows => rows.find(row => row.phase === phase) ?? [])
    return { phase, ...Object.fromEntries(Object.keys(first).map(key => [key, how(same.flatMap(row => row[key as FigureName] ?? []))])) }
  })
}
export const width = (values: number[]) => Math.max(...values) - Math.min(...values)

/** -1 better, 1 worse, 0 the same or not to be judged. Lower is better everywhere. */
export function verdict(name: FigureName, now: number, before: number, spread = 0): -1 | 0 | 1 {
  const { floor, share } = figures[name] as { floor?: number; share?: number }
  if (floor === undefined) return 0
  if (Math.abs(now - before) <= Math.max(floor, share! * before, spread)) return 0
  return now < before ? -1 : 1
}

const round = (value: number) => value.toFixed(Math.abs(value) < 10 ? 1 : 0).replace('.', ',')
const change = (now: number, before?: number) => (before === undefined || round(before) === round(now) ? round(now) : `${round(before)} → ${round(now)}`)

/** Markdown, and columns that line up in a terminal. */
function table(rows: string[][]) {
  const widths = rows[0]!.map((_, column) => Math.max(3, ...rows.map(row => row[column]!.length)))
  const line = (row: string[]) => `| ${row.map((cell, column) => (column ? cell.padStart(widths[column]!) : cell.padEnd(widths[0]!))).join(' | ')} |`
  const rule = widths.map((size, column) => (column ? `${'-'.repeat(size - 1)}:` : '-'.repeat(size)))
  return [line(rows[0]!), line(rule), ...rows.slice(1).map(line)].join('\n')
}

export function report(now: Result, before: Result | null): string {
  const packed = ({ assets }: Result) => assets.reduce((sum, { packed }) => sum + packed, 0) / 1000
  const starts = [
    ['Première image', 's', now.mounted / 1000, before && before.mounted / 1000],
    ['Fin de l’animation', 's', now.revealed / 1000, before && before.revealed / 1000],
    ['Code compressé', 'ko', packed(now), before && packed(before)],
  ] as const
  const about = ({ name, passes = 1, load, slowdown, code }: Result) =>
    `${name}${code ? ` (${code})` : ''} : ${passes} passe${passes > 1 ? 's' : ''}, processeur ralenti ${slowdown} fois${load === undefined ? '' : `, machine chargée à ${Math.round(load * 100)} %`}`
  const read = (row: Row | undefined, name: FigureName) => {
    if (name !== 'uploads' || row?.uploads === undefined) return row?.[name]
    return row.uploads / Math.max(1, row.map! + row.car!)
  }
  const disturbed = [now, before].some(result => (result?.load ?? 0) > BUSY_MACHINE)

  const better: string[] = []
  const worse: string[] = []
  const cell = (row: Row, name: FigureName) => {
    const value = read(row, name)
    if (value === undefined) return ''
    const old = before?.rows.find(({ phase }) => phase === row.phase)
    const previous = read(old, name)
    const text = change(value, previous)
    if (previous === undefined || (disturbed && timed.has(name)) || (mixed.has(name) && !worthJudging(name, row, old!))) return text
    const spread = name === 'uploads' ? [0] : [now, before!].map(result => result.spread?.find(({ phase }) => phase === row.phase)?.[name] ?? 0)
    const judged = verdict(name, value, previous, Math.max(...spread))
    if (!judged) return text
    const list = judged < 0 ? better : worse
    list.push(`${row.phase}, ${figures[name].label} : ${text}${figures[name].unit && ` ${figures[name].unit}`}`)
    return `${text} ${judged < 0 ? '✓' : '✗'}`
  }
  const tables = Object.entries(sections).map(([title, names]) => {
    const shown = names.filter(name => now.rows.some(row => row[name] !== undefined))
    const rows = now.rows.filter(row => shown.some(name => row[name] !== undefined))
    const heading = shown.map(name => (figures[name].unit ? `${figures[name].label} (${figures[name].unit})` : figures[name].label))
    return rows.length && table([[title, ...heading], ...rows.map(row => [row.phase, ...shown.map(name => cell(row, name))])])
  })

  return [
    before ? `Avant : ${about(before)}\nAprès : ${about(now)}` : about(now),
    table([['Démarrage', ''], ...starts.map(([label, unit, value, old]) => [label, `${change(value, old ?? undefined)} ${unit}`])]),
    ...tables,
    before && disturbed && 'Machine occupée par autre chose : les temps sont montrés, pas jugés.',
    before && `Mieux (${better.length})${better.map(line => `\n- ${line}`).join('')}`,
    before && `Moins bien (${worse.length})${worse.map(line => `\n- ${line}`).join('')}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}
