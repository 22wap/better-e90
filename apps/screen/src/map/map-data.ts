import { PMTiles } from 'pmtiles'

const ADDRESS = new URL(`${import.meta.env.BASE_URL}map/ile-de-france.pmtiles`, location.href).href
const AREA = 'Île-de-France'

/** The map kept on board, null when it was never fetched. */
export async function openMap(): Promise<PMTiles | null> {
  const archive = new PMTiles(ADDRESS)
  try {
    await archive.getHeader()
    return archive
  } catch {
    return null
  }
}

/** What is known of the map on board, null when there is none. `date`: day of the OpenStreetMap data. */
export async function mapData(): Promise<{ area: string; date: string | null; bytes: number | null } | null> {
  const archive = await openMap()
  if (!archive) return null
  const [metadata, response] = await Promise.all([
    archive.getMetadata() as Promise<Record<string, string>>,
    fetch(ADDRESS, { method: 'HEAD' }),
  ])
  return {
    area: AREA,
    date: metadata['planetiler:osm:osmosisreplicationtime'] ?? null,
    bytes: Number(response.headers.get('content-length')) || null,
  }
}
