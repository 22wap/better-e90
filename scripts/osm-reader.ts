import { open } from 'node:fs/promises'
import { inflateSync } from 'node:zlib'

/** A minimal reader of OpenStreetMap extracts (.osm.pbf), for things that have tags: https://wiki.openstreetmap.org/wiki/PBF_Format */

export type Tags = Record<string, string>
/** Middle of what bears the tags. */
export type Feature = { tags: Tags; longitude: number; latitude: number }

const VARINT = 0
const BYTES = 2
/** Types of the members of a relation. */
const NODE = 0
const WAY = 1
const NODES_KEPT = 12
const utf8 = new TextDecoder()

/** Protocol buffers, the few parts in use here. Identifiers go over 32 bits, hence no bit operator beyond them. */
class Message {
  at = 0
  constructor(private bytes: Uint8Array) {}
  get more() {
    return this.at < this.bytes.length
  }
  varint() {
    let value = 0
    for (let factor = 1; ; factor *= 128) {
      const byte = this.bytes[this.at++]!
      value += (byte & 127) * factor
      if (byte < 128) return value
    }
  }
  signed() {
    const value = this.varint()
    return value % 2 ? -(value + 1) / 2 : value / 2
  }
  slice() {
    const size = this.varint()
    this.at += size
    return this.bytes.subarray(this.at - size, this.at)
  }
  /** Calls `read` for each field; it must consume the value or return false. */
  fields(read: (field: number) => unknown) {
    while (this.more) {
      const key = this.varint()
      if (read(key >>> 3) !== false) continue
      const type = key & 7
      if (type === VARINT) this.varint()
      else if (type === BYTES) this.slice()
      else this.at += type === 1 ? 8 : 4
    }
  }
}

const EMPTY = new Uint8Array()
const NOTHING = new Message(EMPTY)

function packed(bytes: Uint8Array, signed = false) {
  const message = new Message(bytes)
  const values: number[] = []
  while (message.more) values.push(signed ? message.signed() : message.varint())
  return values
}

/** Identifiers are written as differences. */
function identifiers(bytes: Uint8Array) {
  const values = packed(bytes, true)
  for (let at = 1; at < values.length; at++) values[at]! += values[at - 1]!
  return values
}

/** A way or a relation, its members still to be read: most are of no use. */
function readShape(bytes: Uint8Array, relation: boolean) {
  const shape = { id: 0, keys: [] as number[], values: [] as number[], members: EMPTY as Uint8Array, types: EMPTY as Uint8Array }
  const message = new Message(bytes)
  message.fields(field => {
    if (field === 1) shape.id = message.varint()
    else if (field === 2) shape.keys = packed(message.slice())
    else if (field === 3) shape.values = packed(message.slice())
    else if (field === (relation ? 9 : 8)) shape.members = message.slice()
    else if (relation && field === 10) shape.types = message.slice()
    else return false
  })
  return shape
}

/** Enough to know where a shape is. */
const sample = (nodes: number[]) => nodes.filter((_, at) => at % Math.ceil(nodes.length / NODES_KEPT) === 0)

/** The compressed blocks of the file, in order: nodes, then ways, then relations. */
async function blocksOf(path: string) {
  const file = await open(path)
  const { size } = await file.stat()
  const blocks: { at: number; size: number }[] = []
  const read = async (at: number, length: number) => (await file.read(Buffer.alloc(length), 0, length, at)).buffer
  for (let at = 0; at < size;) {
    const headerSize = (await read(at, 4)).readUInt32BE()
    const header = new Message(await read(at + 4, headerSize))
    let type = ''
    let blobSize = 0
    header.fields(field => {
      if (field === 1) type = utf8.decode(header.slice())
      else if (field === 3) blobSize = header.varint()
      else return false
    })
    at += 4 + headerSize
    if (type === 'OSMData') blocks.push({ at, size: blobSize })
    at += blobSize
  }
  return {
    blocks,
    close: () => file.close(),
    async open({ at, size }: { at: number; size: number }) {
      const blob = new Message(await read(at, size))
      let data = new Uint8Array()
      blob.fields(field => {
        if (field === 1) data = Uint8Array.from(blob.slice())
        else if (field === 3) data = new Uint8Array(inflateSync(blob.slice()))
        else return false
      })
      return data
    },
  }
}

class Middle {
  private west = Infinity
  private east = -Infinity
  private south = Infinity
  private north = -Infinity
  constructor(readonly tags: Tags) {}
  add(longitude: number, latitude: number) {
    this.west = Math.min(this.west, longitude)
    this.east = Math.max(this.east, longitude)
    this.south = Math.min(this.south, latitude)
    this.north = Math.max(this.north, latitude)
  }
  get known() {
    return this.west <= this.east
  }
  get longitude() {
    return (this.west + this.east) / 2
  }
  get latitude() {
    return (this.south + this.north) / 2
  }
}

/** Everything whose tags are `wanted`. Reads the file backwards: relations name their ways, which name their nodes. */
export async function readFeatures(path: string, wanted: (tags: Tags) => boolean): Promise<Feature[]> {
  const features: Feature[] = []
  const middles: Middle[] = []
  const ofWay = new Map<number, Middle[]>()
  const ofNode = new Map<number, Middle[]>()
  const attach = (to: Map<number, Middle[]>, id: number, middle: Middle) => {
    const known = to.get(id)
    if (known) known.push(middle)
    else to.set(id, [middle])
  }

  const file = await blocksOf(path)
  for (const block of file.blocks.reverse()) {
    const message = new Message(await file.open(block))
    const strings: Uint8Array[] = []
    const groups: Uint8Array[] = []
    let granularity = 100
    let latitudeOffset = 0
    let longitudeOffset = 0
    message.fields(field => {
      if (field === 1) {
        const table = new Message(message.slice())
        table.fields(() => void strings.push(table.slice()))
      } else if (field === 2) groups.push(message.slice())
      else if (field === 17) granularity = message.varint()
      else if (field === 19) latitudeOffset = message.varint()
      else if (field === 20) longitudeOffset = message.varint()
      else return false
    })
    const texts: (string | undefined)[] = []
    const text = (at: number) => (texts[at] ??= utf8.decode(strings[at]))
    const degrees = (value: number, offset: number) => (offset + value * granularity) * 1e-9

    for (const group of groups) {
      const content = new Message(group)
      content.fields(field => {
        if (field === 2) {
          let [ids, latitudes, longitudes, tagged] = [NOTHING, NOTHING, NOTHING, NOTHING]
          const dense = new Message(content.slice())
          dense.fields(part => {
            if (part === 1) ids = new Message(dense.slice())
            else if (part === 8) latitudes = new Message(dense.slice())
            else if (part === 9) longitudes = new Message(dense.slice())
            else if (part === 10) tagged = new Message(dense.slice())
            else return false
          })
          let id = 0
          let latitude = 0
          let longitude = 0
          while (ids.more) {
            id += ids.signed()
            latitude += latitudes.signed()
            longitude += longitudes.signed()
            const middles = ofNode.get(id)
            middles?.forEach(middle => middle.add(degrees(longitude, longitudeOffset), degrees(latitude, latitudeOffset)))
            let key = tagged.more ? tagged.varint() : 0
            if (!key) continue
            const tags: Tags = {}
            for (; key; key = tagged.varint()) tags[text(key)] = text(tagged.varint())
            if (wanted(tags))
              features.push({ tags, longitude: degrees(longitude, longitudeOffset), latitude: degrees(latitude, latitudeOffset) })
          }
        } else if (field === 3 || field === 4) {
          const relation = field === 4
          const shape = readShape(content.slice(), relation)
          const tags: Tags = {}
          shape.keys.forEach((key, at) => (tags[text(key)] = text(shape.values[at]!)))
          const inside = relation ? [] : (ofWay.get(shape.id) ?? [])
          const own = wanted(tags) ? [new Middle(tags)] : []
          middles.push(...own)
          const bearers = [...own, ...inside]
          if (!bearers.length) return
          const members = identifiers(shape.members)
          const types = packed(shape.types)
          const nodes = sample(relation ? members.filter((_, at) => types[at] === NODE) : members)
          const ways = relation ? members.filter((_, at) => types[at] === WAY) : []
          for (const middle of bearers) {
            nodes.forEach(node => attach(ofNode, node, middle))
            ways.forEach(way => attach(ofWay, way, middle))
          }
        } else return false
      })
    }
  }
  await file.close()
  return [...features, ...middles.filter(middle => middle.known).map(({ tags, longitude, latitude }) => ({ tags, longitude, latitude }))]
}
