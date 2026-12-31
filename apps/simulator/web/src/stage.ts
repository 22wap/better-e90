import { byId, press, setText } from './dom'

const WIDTH = 1920
const HEIGHT = 720
const RETRY_MS = 2000
/** Height kept for the table and the parking corner below the screen, unless the screen would become unreadable. */
const BENCH_HEIGHT = 280
const MIN_SCALE = 0.4

const sidePadding = (element: HTMLElement) => {
  const { paddingLeft, paddingRight } = getComputedStyle(element)
  return parseFloat(paddingLeft) + parseFloat(paddingRight)
}

/** The screen under test: a page of exactly 1920 × 720, whatever the room left for it. */
export function stage(address: URL) {
  const container = byId('stage')
  const viewport = container.querySelector<HTMLElement>('.viewport')!
  const caption = container.querySelector<HTMLElement>('.caption')!
  const bench = byId('bench')
  const quick = byId('quick')
  const frame = byId<HTMLIFrameElement>('screen')
  const absent = byId('absent')
  const real = byId<HTMLButtonElement>('real')
  let actualSize = false
  let attempt = 0

  /** The largest whole screen that fits: its shape never changes and nothing is ever cut. */
  const fit = () => {
    const bezelWidth = viewport.offsetWidth - viewport.clientWidth
    const bezelHeight = viewport.offsetHeight - viewport.clientHeight
    const around = sidePadding(container) + bezelWidth
    const top = viewport.getBoundingClientRect().top + window.scrollY
    const byWidth = (container.clientWidth - around) / WIDTH
    const byHeight = Math.max(MIN_SCALE, (window.innerHeight - top - bezelHeight - quick.offsetHeight - BENCH_HEIGHT) / HEIGHT)
    const roomForActualSize = bench.clientWidth - sidePadding(bench) - around >= WIDTH
    const showActualSize = actualSize && roomForActualSize
    const scale = showActualSize ? 1 : Math.min(1, byWidth, byHeight)
    viewport.style.width = `${WIDTH * scale}px`
    viewport.style.height = `${HEIGHT * scale}px`
    caption.style.width = `${WIDTH * scale + bezelWidth}px`
    viewport.style.setProperty('--scale', String(scale))
    bench.classList.toggle('actualSize', showActualSize)
    press(real, showActualSize)
    real.disabled = !roomForActualSize
    real.title = roomForActualSize ? 'Taille réelle' : 'Fenêtre trop petite pour la taille réelle : utilisez « Ouvrir seul »'
    setText(byId('zoom'), `${Math.round(scale * 100)} %`)
  }
  const watcher = new ResizeObserver(fit)
  watcher.observe(container)
  watcher.observe(quick)
  window.addEventListener('resize', fit)

  real.addEventListener('click', () => {
    actualSize = !actualSize
    fit()
  })

  /** Loading an address nobody serves would leave a browser error page in the frame: wait for an answer first. */
  async function load() {
    const mine = ++attempt
    absent.hidden = false
    frame.hidden = true
    setText(absent, `Connexion à ${address.origin}…`)
    while (mine === attempt) {
      const answers = await fetch(address, { mode: 'no-cors' }).then(
        () => true,
        () => false,
      )
      if (mine !== attempt) return
      if (answers) {
        absent.hidden = true
        frame.hidden = false
        frame.src = address.href
        return
      }
      setText(absent, `Aucun écran sur ${address.origin}. Lancez « bun run dev » dans apps/screen : il s’affichera ici tout seul.`)
      await new Promise(resolve => setTimeout(resolve, RETRY_MS))
    }
  }

  byId<HTMLAnchorElement>('alone').href = address.href
  byId('reload').addEventListener('click', load)
  void load()
}
