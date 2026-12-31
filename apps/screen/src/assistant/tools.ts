import type { AssistantTool } from '@e90/protocol'
import { useTargets } from '../actions/targets'
import { useDisplay, usePosition } from '../device'
import { useNavigation, type Place, type Point } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import type { Music } from './music'
import { settle } from './places'
import { useReport, type Subject } from './report'

const SEARCH_TIMEOUT_MS = 8000

/**
 * - done: it is done, and this says it. Nothing more to add.
 * - tell: what answers the driver, read as it is on board, and with its own words by a model
 * - choices: several places, for the driver to choose
 * - close: the driver wants nothing more
 */
export type Outcome = { done: string; detail?: string | null } | { tell: string } | { choices: Place[] } | { close: true }

type Tool = Omit<AssistantTool, 'name'> & { /** Changes nothing once `signal` is aborted. */ run(args: never, signal: AbortSignal): Outcome | Promise<Outcome> }

const object = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false })
const oneOf = (values: readonly string[]) => ({ type: 'string', enum: values })

/** What the assistant may do. The car itself is out of its reach: it reads it, and never commands it. */
export function useTools({ music, spoken }: { music: Music; /** This exchange is a spoken one. */ spoken(): boolean }) {
  const navigation = useNavigation()
  const preferences = usePreferences()
  const stage = useStage()
  const targets = useTargets()
  const report = useReport(music)
  const { position } = usePosition()
  const { turn } = useDisplay()
  let choices: Place[] = []

  const screens = () => ['Accueil', 'Choisir une destination', ...targets.value.map(({ view, label, group }) => (view ? `${group} : ${label}` : group))]

  function leaveFor(place: Place) {
    navigation.start(place)
    stage.goHome()
    return { done: `En route vers ${place.name}`, detail: place.detail }
  }

  /** Made for each exchange: the pages have the names the driver gives them. */
  const createTools = (): Record<string, Tool> => ({
    go_to: {
      description: 'Searches a place, an address or a business near the car and starts the guidance. Call it as soon as a destination is named.',
      parameters: object({ place: { type: 'string', description: 'The place as said, in French, with its town when given. Example: "gare de Melun"' } }),
      async run({ place }: { place: string }, signal) {
        const here: Point | null = position.value && [position.value.longitude, position.value.latitude]
        const places = await navigation.find(place, here, AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)])).catch(() => null)
        signal.throwIfAborted()
        if (!places) return { tell: 'La recherche ne marche pas pour le moment' }
        const found = settle(place, places, here)
        if (!found) return { tell: 'Je ne trouve pas cet endroit. Dites-le autrement, ou avec sa ville.' }
        if ('place' in found) return leaveFor(found.place)
        choices = found.choices
        return { choices }
      },
    },
    choose_place: {
      description: 'Starts the guidance to one of the numbered places on the screen, when the driver picks one by its number, its name or its town.',
      parameters: object({ number: { type: 'integer', minimum: 1, maximum: 3 } }),
      run({ number }: { number: number }) {
        const place = choices[number - 1]
        return place ? leaveFor(place) : { tell: 'Ce numéro n’est pas à l’écran' }
      },
    },
    go_home_or_to_work: {
      description: 'Starts the guidance to the home or to the workplace of the driver.',
      parameters: object({ where: oneOf(['home', 'work']) }),
      run({ where }: { where: 'home' | 'work' }) {
        const place = preferences[where]
        if (!place) return { tell: `L’adresse du ${where === 'home' ? 'domicile' : 'travail'} n’est pas définie. Elle se choisit dans les réglages, page Trajets.` }
        return { ...leaveFor(place), done: where === 'home' ? 'En route vers la maison' : 'En route vers le travail' }
      },
    },
    stop_guidance: {
      description: 'Ends the current guidance.',
      parameters: object({}),
      run() {
        if (!navigation.destination.value) return { tell: 'Aucun guidage en cours' }
        navigation.stop()
        return { done: 'Guidage arrêté' }
      },
    },
    set_route_options: {
      description: 'Avoids toll roads or motorways, or allows them again. Only give what changes.',
      parameters: object({ avoidTolls: { type: 'boolean' }, avoidMotorways: { type: 'boolean' } }, []),
      run({ avoidTolls, avoidMotorways }: { avoidTolls?: boolean; avoidMotorways?: boolean }) {
        const said: string[] = []
        if (avoidTolls !== undefined) {
          preferences.avoidTolls = avoidTolls
          said.push(avoidTolls ? 'sans péage' : 'péages permis')
        }
        if (avoidMotorways !== undefined) {
          preferences.avoidMotorways = avoidMotorways
          said.push(avoidMotorways ? 'sans autoroute' : 'autoroutes permises')
        }
        return { done: `Itinéraires ${said.join(', ')}` }
      },
    },
    control_music: {
      description: 'Plays, pauses, goes to the next or the previous track. Cannot search for a song.',
      parameters: object({ action: oneOf(['play', 'pause', 'next', 'previous']) }),
      run({ action }: { action: 'play' | 'pause' | 'next' | 'previous' }) {
        if (!music.media.value) return { tell: 'Aucune musique : il faut connecter le téléphone' }
        if (action === 'play') music.play(spoken())
        else music[action]()
        return { done: { play: 'Musique', pause: 'Musique en pause', next: 'Morceau suivant', previous: 'Morceau précédent' }[action] }
      },
    },
    open_screen: {
      description: 'Shows one of the screens.',
      parameters: object({ screen: oneOf(screens()) }),
      run({ screen }: { screen: string }) {
        const index = screens().indexOf(screen)
        if (index < 0) return { tell: 'Cette page n’existe pas' }
        if (index === 0) stage.goHome()
        else if (index === 1) {
          if (stage.movement.value === 'rolling') return { tell: 'Cette page s’ouvre à l’arrêt. En roulant, dites votre destination.' }
          stage.openPlan()
        } else {
          const { app, view } = targets.value[index - 2]!
          stage.open(app, view ?? undefined)
        }
        return { done: screen.split(' : ').at(-1)! }
      },
    },
    show_parking: {
      description:
        'Shows what is around the car: the reversing camera and the parking sensors. Only at low speed. The page "Stationnement" of the settings only holds its settings.',
      parameters: object({}),
      run() {
        if (stage.parking.value !== 'full') stage.toggleParking()
        // The stage alone knows how fast is too fast.
        return stage.parking.value === 'full' ? { done: 'Vue de stationnement' } : { tell: 'Seulement à moins de 10 km/h' }
      },
    },
    orient_map: {
      description: 'Turns the map with north up, or with the road ahead up.',
      parameters: object({ up: oneOf(['north', 'heading']) }),
      run({ up }: { up: 'north' | 'heading' }) {
        preferences.mapOrientation = up
        return { done: up === 'north' ? 'Nord en haut' : 'Carte dans le sens de la route' }
      },
    },
    screen_off: {
      description: 'Turns the display off. A button of the console brings it back.',
      parameters: object({}),
      run() {
        void turn(false)
        return { close: true }
      },
    },
    read_car: {
      description:
        'The state of the car at this instant: speed, temperatures, fuel, range, consumption, doors, alerts, service, and also the current trip (arrival, distance left), the time and the music being played. Always call it before answering about any of these.',
      parameters: object({}),
      // A model reads it all. On board, the question says what it is about.
      run: ({ about }: { about?: readonly Subject[] }) => ({ tell: about ? report.about(about) : report.all() }),
    },
    end: {
      description: 'Closes the assistant, when the driver says thank you, never mind or stop talking.',
      parameters: object({}),
      run: () => ({ close: true }),
    },
  })

  return {
    list: () => Object.entries(createTools()).map(([name, { description, parameters }]) => ({ name, description, parameters })),
    screens,
    leaveFor,
    async run(name: string, args: string, signal: AbortSignal): Promise<Outcome> {
      const tool = createTools()[name]
      return tool ? tool.run(JSON.parse(args) as never, signal) : { tell: 'Je ne sais pas faire cela' }
    },
  }
}

export const instructions = `You are the voice of the screen of a car, a BMW 318d from 2009. You talk with its driver, who may be driving.
# Language
Always French, with "vous", plain and calm. Never English.
# Length
One sentence, 20 words at most: it is read at a glance. No list, no markdown, no greeting, no "bien sûr", no question back, no offer of further help.
# Tools
Act at once, without announcing it and without asking for confirmation. Several requests in one sentence: call all the tools together.
Only tools know about the car, the trip and the music. Never guess a value: when it is "inconnu", say the car does not give it.
Say numbers with their unit, rounded as one would say them aloud. Mention a value that is not normal.
About an alert, say what it means and what to do. When it asks to stop, say so first.
After several places were found, ask which one in 8 words at most: they are already on the screen, do not read them.
# Limits
You cannot lock, open, heat or change anything on the car, call, send messages, search for songs, nor know the weather or the traffic. Say so in a few words.
A general question gets a very short answer when you know it.
If the words are unclear or only noise, ask to repeat in 4 words.`
