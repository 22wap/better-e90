import { appCatalogue } from '../apps/catalogue'
import { useAssistant } from '../assistant'
import { useDisplay, useMedia, useProjection } from '../device'
import { useNavigation } from '../navigation'
import { usePreferences, type ButtonAction } from '../preferences/preferences'
import { useStage } from '../stage/stage'

/** Everything a button can do, whoever presses it: the console, the steering wheel. */
export function useActions() {
  const stage = useStage()
  const navigation = useNavigation()
  const preferences = usePreferences()
  const media = useMedia()
  const { turn } = useDisplay()
  const projection = useProjection()
  const assistant = useAssistant()

  /** The home, then the apps, in the order of the side bar. */
  function moveScreen(by: 1 | -1) {
    const screens = [null, ...appCatalogue.map(({ name }) => name)]
    const name = screens.at((screens.indexOf(stage.app.value) + by) % screens.length)
    if (name) stage.open(name)
    else stage.goHome()
  }

  /** The phone's screen covers ours: it goes first when a button asks for something of ours. */
  function uncover() {
    if (projection.shown.value) void projection.close()
  }

  return {
    act(action: ButtonAction) {
      switch (action.do) {
        case 'home':
          uncover()
          return stage.goHome()
        case 'plan':
          uncover()
          return stage.openPlan()
        case 'parking':
          uncover()
          return stage.toggleParking()
        case 'open':
          uncover()
          return stage.open(action.app, action.view ?? undefined)
        case 'nextScreen':
          uncover()
          return moveScreen(1)
        case 'previousScreen':
          uncover()
          return moveScreen(-1)
        case 'goTo': {
          uncover()
          const place = preferences[action.place]
          if (!place) return stage.openPlan()
          navigation.start(place)
          return stage.goHome()
        }
        case 'assistant':
          uncover()
          return assistant.toggle()
        case 'playPause':
          return void media.toggle()
        case 'nextTrack':
          return void media.next()
        case 'previousTrack':
          return void media.previous()
        case 'projection':
          return void (projection.shown.value ? projection.close() : projection.kind.value && projection.open())
        case 'screenOff':
          return void turn(false)
      }
    },
  }
}
