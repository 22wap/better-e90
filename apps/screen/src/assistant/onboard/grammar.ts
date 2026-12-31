import type { Subject } from '../report'
import { plain } from '../words'
import { readNumber } from './numbers'

export type Order = { name: string; args: Record<string, unknown> }
export type Understood = {
  orders: Order[]
  /** It may go on after a breath: a name, or `mets la musique` before `en pause`. */
  open: boolean
}
/** `choosing`: numbered places are on the screen. */
type Situation = { screens: readonly string[]; choosing: boolean }

const TRACK = '(?:musique|chanson|morceau|titre|piste|son)'
const STREET = '(?:rue|avenue|boulevard|place|chemin|allee|quai|impasse|route|square|cours)'
const LANDMARK = '(?:gare|aeroport|chateau|hopital|mairie|musee|parc|stade|centre commercial|station service|parking|porte)'
const TO = '(?:a|au|aux|vers|pour|chez|dans|en|jusqu (?:a|au|aux|en|chez))'
const PARKING_VIEW = '(?:camera|(?:vue|aide) (?:de |du |au )?(?:stationnement|parking|recul)|(?:radars?|capteurs) de (?:recul|stationnement)|stationnement$)'
const LEAVE = '(?:ova|emmen|ramen|amen|conduis|condui|guid|rentr|retourn|all|vais|va|direction|itineraire|rend)[a-z]*'
const POLITE = /\b(?:s il (?:te|vous) plait|euh|heu|hein|ok|dis|alors|maintenant)\b/g

const order = (name: string, args: Order['args'] = {}): Order => ({ name, args })

const ordinals = [/\b(?:1|une?|premiere?|oui)$/, /\b(?:2|deux|deuxieme|seconde?)$/, /\b(?:3|trois|troisieme)$/]

function chosen(said: string) {
  const index = said.split(' ').length <= 4 ? ordinals.findIndex(ordinal => ordinal.test(said)) : -1
  return index >= 0 && order('choose_place', { number: index + 1 })
}

/** Tolls and motorways, wished or not. */
function routeOptions(said: string) {
  const tolls = /\bpeages?\b/.test(said)
  const motorways = /\bautoroutes?\b/.test(said)
  if (!tolls && !motorways) return false
  const allowed = /\bn evit|\bplus evit|\bevite[a-z]* p(?:lus|as)\b/.test(said)
  const avoided = !allowed && /\b(?:evit|sans|pas|plus|aucun)/.test(said)
  if (!allowed && !avoided && !/\b(?:avec|repren|autoris|perme|accept|prend|remet|peu[xt]|par)/.test(said)) return false
  return order('set_route_options', { ...(tolls && { avoidTolls: avoided }), ...(motorways && { avoidMotorways: avoided }) })
}

/** The one with the most words among those named. */
function namedScreen(said: string, screens: readonly string[]) {
  const words = said.split(' ')
  const named = screens
    .map(screen => ({ screen, label: plain(screen.split(' : ').at(-1)!).split(' ') }))
    .filter(({ label }) => label.every(word => words.includes(word)))
  return named.sort((a, b) => b.label.length - a.label.length)[0]?.screen
}

/** `douze rues de la paix` is how the engine writes `12 rue de la Paix`, and `velizy ii` how it writes `Vélizy 2`. */
export function readPlace(said: string) {
  const words = said.replace(/\bii$/, '2').split(' ')
  const number = readNumber(words)
  if (!number) return words.join(' ')
  const rest = words.slice(number.length).join(' ')
  const street = new RegExp(`^((?:bis |ter )?${STREET})s?\\b`)
  return street.test(rest) ? `${number.value} ${rest.replace(street, '$1')}` : words.join(' ')
}

const places = [
  `\\b(?:emmen|amen|men|ramen|conduis|condui|guid|depos)[a-z]*(?: moi| nous)? ${TO} (.+)$`,
  `\\b(?:all[a-z]*|vais|o?va|rend[a-z]*|roul[a-z]*|par[ts]|partir)(?: moi| nous)? ${TO} (.+)$`,
  `\\b(?:itineraire|route|gps|navigation|guidage|trajet|cap) (?:${TO}|sur) (.+)$`,
  `^(?:en )?(?:direction|destination) (?:${TO} )?(.+)$`,
  `^(?:je )?(?:trouv|cherch)[a-z]*(?: moi| nous)? (?:une? |l[ae]s? |l )?(.+)$`,
  `^((?:[a-z0-9]+ ){0,5}${STREET}s? .+)$`,
  // Even when the verb was heard as something else.
  `^(?:[a-z]+ )?(?:${TO} |l[ae]? )?(${LANDMARK} .+)$`,
].map(pattern => new RegExp(pattern))

/** What it is about, by its words. The first that answers is the right one. */
const questions: readonly [RegExp, ...Subject[]][] = [
  [/\b(?:revision|vidange|entretien|plaquettes)\b/, 'service'],
  [/\barriv|\bcombien de temps|\bdestination\b/, 'trip'],
  [new RegExp(`\\b(?:quoi|quel[a-z]*|comment|qui|nom)\\b.*\\b(?:${TRACK}|chante|joue)\\b`), 'music'],
  [/\bhuile\b/, 'oil'],
  [/\beau\b|\brefroidissement\b/, 'water'],
  [/\bmoteur\b.*\bchaud|\btemperature.*\bmoteur/, 'water', 'oil'],
  [/\bautonomie\b|\bcombien de (?:kilometres|bornes)|\bkilometres\b.*\b(?:reste|faire|plein)/, 'range'],
  [/\bconsomm/, 'consumption'],
  [/\b(?:essence|gazole|gasoil|gas oil|diesel|carburant|reservoir|plein)\b/, 'fuel', 'range'],
  [/\balertes?\b|\bvoyants?\b|\bproblemes?\b|\btout va bien\b/, 'alerts'],
  [/\bpneus?\b/, 'tyres'],
  [/\b(?:portes?|coffre|capot)\b.*\b(?:ouverte?s?|fermee?s?)\b/, 'openings'],
  [/\bbatterie\b/, 'battery'],
  [/\bquelle heure\b|\bheure est il\b/, 'time'],
  [/\b(?:dehors|exterieure?)\b/, 'outside'],
  [/\b(?:interieure?|habitacle)\b/, 'inside'],
  // Of what, it was not heard.
  [/\btemperature\b/, 'outside', 'water', 'oil'],
]

function readOne(said: string, { screens, choosing }: Situation): Understood | null {
  const is = (pattern: string) => new RegExp(`^(?:${pattern})$`).test(said)
  const has = (pattern: string) => new RegExp(`\\b(?:${pattern})`).test(said)
  const closed = (found: Order): Understood => ({ orders: [found], open: false })

  const choice = choosing && chosen(said)
  if (choice) return closed(choice)
  if (is('(?:non )*(?:(?:rien|laisse|tomber|annule[rz]?|stop|merci|c est bon|c est tout|tais toi|oublie|non)(?: |$))+')) return closed(order('end'))
  if (has('etein[a-z]* (?:l |un )?ecran|(?:coupe|ferme)[rz]? l ecran') || is('est un ecran')) return closed(order('screen_off'))
  if (has('(?:arret|stop|annul|coup|quitt|supprim|termin)[a-z]* (?:.* )?(?:guidage|navigation|itineraire|trajet|gps|guider)\\b')) return closed(order('stop_guidance'))
  if (has('nord\\b.*\\bhaut\\b')) return closed(order('orient_map', { up: 'north' }))
  if (has('carte\\b.*\\bsens\\b|sens de la (?:route|marche)\\b')) return closed(order('orient_map', { up: 'heading' }))

  if (
    !has('reglages?\\b|page\\b|ferm|etein|coup|arret|enlev|quitt|cach') &&
    (is(`(?:l[ae] )?${PARKING_VIEW}(?: de recule?| arriere)?`) || has(`(?:ouvr|affich|montr|mets?|mais|lanc|activ|allum|voir|vois)[a-z]* (?:.* )?${PARKING_VIEW}(?: |$)`))
  )
    return closed(order('show_parking'))

  if (has('(?:ouvr|affich|montr)[a-z]*|page|retourn[a-z]* a l accueil|reviens a l accueil|accueil$')) {
    const screen = namedScreen(said, screens)
    if (screen) return closed(order('open_screen', { screen }))
  }

  const subject = questions.find(([pattern]) => pattern.test(said))
  if (subject) return closed(order('read_car', { about: subject.slice(1) }))

  const music = (action: string) => closed(order('control_music', { action }))
  if (has(`${TRACK}\\b.*(?:suivant|prochain|d apres)|(?:prochaine?|autre) ${TRACK}|(?:chang|saut|pass)[a-z]* (?:de |la |cette |le |ce )?${TRACK}`) || is('(?:l[ae] |au |a la )?suivante?')) return music('next')
  if (has(`${TRACK}\\b.*(?:precedent|d avant)|precedente? ${TRACK}`) || is('(?:l[ae] )?precedente?')) return music('previous')
  if (has(`(?:pause|coup|arret|stop|etein)[a-z]* (?:.* )?${TRACK}\\b|${TRACK} en pause`) || is('(?:mets |mais )?(?:en )?pause|silence')) return music('pause')
  if (has(`(?:lanc|relanc|jou|mets?|mais|remet|repren|allum|continu)[a-z]* (?:l[ae] |du |de la )?${TRACK}$`) || is('lecture|play')) return { ...music('play'), open: true }

  const options = routeOptions(said)
  // `à Melun sans autoroute`: the place is asked too.
  const wanted = options ? said.replace(/ (?:sans|en evitant|avec|par)\b.*\b(?:peages?|autoroutes?)\b.*$/, '') : said
  const where = readTrip(wanted === said && options ? '' : wanted)
  if (where) return { orders: [...(options ? [options] : []), where], open: where.name === 'go_to' }
  return options ? closed(options) : null
}

function readTrip(said: string) {
  const goes = new RegExp(`\\b${LEAVE}\\b`).test(said)
  if (/^(?:on |je |je veux |allez )?rentre[rz]?$/.test(said) || (goes && /\b(?:maison|domicile|chez (?:moi|nous))$/.test(said)))
    return order('go_home_or_to_work', { where: 'home' })
  if (goes && /\b(?:travail|bureau|boulot)$/.test(said)) return order('go_home_or_to_work', { where: 'work' })
  const place = places.map(pattern => pattern.exec(said)?.[1]).find(Boolean)
  return place ? order('go_to', { place: readPlace(place) }) : null
}

/**
 * The orders of a sentence, null when it is none we know. No model here: the words a driver would use, as the engine writes them,
 * its usual mistakes included.
 */
export function understand(text: string, situation: Situation): Understood | null {
  const said = plain(text).replace(POLITE, ' ').replace(/\s+/g, ' ').trim()
  if (!said) return null
  const parts = said.split(/ (?:et puis|et|puis) /).map(part => readOne(part, situation))
  // `Brie et Angonnes` is one name: only sentences that stand alone are several.
  if (parts.length > 1 && parts.every(part => part !== null)) return { orders: parts.flatMap(({ orders }) => orders), open: parts.at(-1)!.open }
  return readOne(said, situation)
}
