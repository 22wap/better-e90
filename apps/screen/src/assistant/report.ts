import { readingText, unitOf } from '../apps/data/reading-text'
import { readings, useAlerts, useClock, useDoors, useReadings, type Opening, type ReadingKey } from '../car'
import { useNavigation } from '../navigation'
import { formatClock, formatDistance, formatTravelTime } from '../navigation/format'
import type { Music } from './music'

/** What a driver may ask about, in the words of the screen. */
const told: readonly ReadingKey[] = [
  'drive.displayedSpeed',
  'engine.rpm',
  'engine.oilTemperature',
  'engine.coolantTemperature',
  'environment.outsideTemperature',
  'climate.cabinTemperature',
  'trip.fuelLevel',
  'trip.range',
  'trip.consumptionNow',
  'trip.consumptionAverage',
  'trip.distance',
  'trip.duration',
  'trip.speedAverage',
  'trip.odometer',
  'power.batteryVoltage',
  'engine.dpfRegeneration',
  'engine.dpfSoot',
  'alerts.tyrePressure',
  'alerts.serviceOilDistance',
  'alerts.serviceBrakeFrontDistance',
  'alerts.serviceBrakeRearDistance',
  'body.lock',
]

const openings: Record<Opening, string> = {
  frontLeft: 'porte conducteur',
  frontRight: 'porte passager',
  rearLeft: 'porte arrière gauche',
  rearRight: 'porte arrière droite',
  bonnet: 'capot',
  boot: 'coffre',
}
const severities = { stop: 's’arrêter dès que possible', warning: 'à surveiller', info: 'pour information' }

/** The car, the trip and the music at this instant, one fact a line. */
export function useReport({ media, playing }: Music) {
  const { value } = useReadings()
  const { list: alerts } = useAlerts()
  const { open, anyOpen } = useDoors()
  const { now } = useClock()
  const { destination, progress } = useNavigation()

  const measures = () =>
    told.map(key => {
      const reading = readings[key]
      const now = value(key).value
      return `${reading.fullName} : ${now === null ? 'inconnu' : `${readingText(reading, now)} ${unitOf(reading)}`.trim()}`
    })

  function alerting() {
    if (!alerts.value) return 'Alertes : inconnues'
    return `Alertes : ${alerts.value.map(({ number, label, severity }) => `${label ?? `numéro ${number}`} (${severities[severity]})`).join(' ; ') || 'aucune'}`
  }

  function guiding() {
    if (!destination.value) return 'Guidage : aucun'
    if (!progress.value) return `Guidage : vers ${destination.value.name}, itinéraire pas encore connu`
    const { distance, duration, arrival } = progress.value
    return `Guidage : vers ${destination.value.name}, reste ${formatDistance(distance)} et ${formatTravelTime(duration)}, arrivée à ${formatClock(arrival)}`
  }

  function music() {
    if (!media.value) return 'Musique : aucune'
    const { title, artist, album } = media.value
    return `Musique : ${title}, de ${artist || 'artiste inconnu'}${album ? `, album ${album}` : ''} (${playing.value ? 'en lecture' : 'en pause'})`
  }

  return () =>
    [
      `Heure : ${formatClock(now.value ?? new Date())}`,
      ...measures(),
      `Ouvertures : ${open.value.map(name => openings[name]).join(', ') || (anyOpen.value === null ? 'inconnues' : 'tout est fermé')}`,
      alerting(),
      guiding(),
      music(),
    ].join('\n')
}
