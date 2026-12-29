import type { DangerFile, DangerSource } from '../../apps/screen/src/danger/file'
import { LUFOP } from '../../apps/screen/src/danger/file'
import { get } from '../download'
import { placeZone, roadNeeded } from './place'
import { decode, readCameras, Unreadable, unzip, type Camera } from './read'
import type { Roads } from './roads'

const DATASET = 'https://www.data.gouv.fr/api/1/datasets/liste-des-radars-fixes-en-france/'
const LUFOP_PAGE = 'https://lufop.net/zones-de-danger-france-et-europe-asc-et-csv'

type Collection = { source: DangerSource; cameras: Camera[] }

export const dayOf = (date: Date) => date.toISOString().slice(0, 10)

/** The fixed cameras published by the French State. */
export async function fromState(): Promise<Collection> {
  const dataset = (await (await get(DATASET)).json()) as {
    page: string
    resources: { format: string; url: string; last_modified: string }[]
  }
  const files = dataset.resources.filter(({ format }) => format === 'csv')
  const latest = files.toSorted((one, other) => other.last_modified.localeCompare(one.last_modified))[0]
  if (!latest) throw new Error(`Aucun fichier CSV dans ${DATASET}`)
  return {
    source: { name: 'ministère de l’Intérieur', licence: 'Licence Ouverte 2.0', url: dataset.page, date: latest.last_modified.slice(0, 10) },
    cameras: known(readCameras([{ name: '', text: decode(await (await get(latest.url)).bytes()), date: null }])),
  }
}

/** « Zones de danger Europe CSV » of Lufop, zipped or not. `date`: for a file that does not carry its own. `most`: bytes it may unpack to. */
export function fromLufop(name: string, bytes: Buffer, date: string, most?: number): Collection {
  const files = bytes.toString('latin1', 0, 2) === 'PK' ? unzip(bytes, most) : [{ name, text: decode(bytes), date: null }]
  const dates = files.flatMap(file => file.date ?? []).toSorted((one, other) => other.getTime() - one.getTime())
  return {
    source: { name: LUFOP, licence: 'ODbL 1.0', url: LUFOP_PAGE, date: dates[0] ? dayOf(dates[0]) : date },
    cameras: known(readCameras(files)),
  }
}

function known(cameras: Camera[]) {
  if (cameras.length) return cameras
  throw new Unreadable('Aucune zone lue : ce fichier n’a pas la forme attendue (longitude, latitude, description)')
}

/** Without `roads`, the zones follow none. */
export async function makeFile({ source, cameras }: Collection, roads: Roads | null): Promise<DangerFile> {
  const file: DangerFile = { source, dangers: [] }
  for (const camera of cameras) {
    file.dangers.push(placeZone(camera, roads && (await roads.watchedBy(camera, road => roadNeeded(camera, road)))))
  }
  return file
}
