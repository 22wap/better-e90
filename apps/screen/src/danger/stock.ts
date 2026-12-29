import { readDangers, type Dangers } from './data'
import { freshness, openDangers } from './file'

const SHIPPED = `${import.meta.env.BASE_URL}map/danger-zones.json`
const KEY = 'danger-zones'

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

function open() {
  const request = indexedDB.open('e90', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('files')
  return answer(request)
}

/** The last file fetched by the screen. Where a page served without https can still keep one. */
export const savedFile = {
  async read() {
    const database = await open()
    return (await answer(database.transaction('files').objectStore('files').get(KEY))) as string | undefined
  },
  /** Whole or not at all, and really on the disk: the power may go with the ignition. */
  async write(text: string) {
    const writing = (await open()).transaction('files', 'readwrite', { durability: 'strict' })
    writing.objectStore('files').put(text, KEY)
    await new Promise<void>((resolve, reject) => {
      writing.oncomplete = () => resolve()
      writing.onabort = () => reject(writing.error)
    })
  },
}

const shippedFile = async () => (await fetch(SHIPPED)).text()

/** The best of the file shipped with the screen and of the one it fetched since, null when neither can be read. */
export async function loadDangers(): Promise<Dangers | null> {
  const read = [shippedFile, savedFile.read].map(async text => openDangers((await text())!))
  const files = (await Promise.allSettled(read)).flatMap(file => (file.status === 'fulfilled' ? file.value : []))
  const age = ({ source }: (typeof files)[number]) => freshness(source.name, source.date)
  for (const file of files.sort((one, other) => age(other) - age(one))) {
    try {
      return await readDangers(file)
    } catch (error) {
      console.error(error)
    }
  }
  return null
}
