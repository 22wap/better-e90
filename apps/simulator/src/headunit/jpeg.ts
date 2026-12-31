/** A baseline JPEG encoder for a video: one size, one quality, brightness at full size and colours at half (4:2:0). */

const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57,
  50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
]
/** The tables below are the ones the JPEG standard gives as examples (annex K). */
const LUMA_STEPS = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37,
  56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
]
const CHROMA_STEPS = [
  17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99,
  ...new Array<number>(32).fill(99),
]
type Huffman = { counts: number[]; symbols: number[] }
const hex = (text: string) => [...Buffer.from(text, 'hex')]
const LUMA_DC: Huffman = { counts: hex('00010501010101010100000000000000'), symbols: hex('000102030405060708090a0b') }
const CHROMA_DC: Huffman = { counts: hex('00030101010101010101010000000000'), symbols: hex('000102030405060708090a0b') }
const LUMA_AC: Huffman = {
  counts: hex('0002010303020403050504040000017d'),
  symbols: hex(
    '01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a' +
      '535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6' +
      'c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa',
  ),
}
const CHROMA_AC: Huffman = {
  counts: hex('00020102040403040705040400010277'),
  symbols: hex(
    '000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748' +
      '494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3' +
      'c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa',
  ),
}

/** Symbol → code and its length, packed as `code << 5 | length`. */
function codesOf({ counts, symbols }: Huffman) {
  const codes = new Int32Array(256)
  let code = 0
  let next = 0
  counts.forEach((count, index) => {
    for (let i = 0; i < count; i++) codes[symbols[next++]!] = (code++ << 5) | (index + 1)
    code <<= 1
  })
  return codes
}

const scaled = (steps: number[], quality: number) => {
  const scale = quality < 50 ? 5000 / quality : 200 - quality * 2
  return steps.map(step => Math.min(255, Math.max(1, Math.floor((step * scale + 50) / 100))))
}

/** The transform below leaves each coefficient multiplied by these: the division by the step undoes it. */
const AAN = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.5411961, 0.275899379]
const factorsOf = (steps: number[]) => Float32Array.from(steps, (step, i) => 1 / (step * AAN[i >> 3]! * AAN[i & 7]! * 8))

/** Cosine transform of eight values (Arai, Agui, Nakajima). */
function transform(d: Float32Array, i: number, stride: number) {
  const i1 = i + stride
  const i2 = i1 + stride
  const i3 = i2 + stride
  const i4 = i3 + stride
  const i5 = i4 + stride
  const i6 = i5 + stride
  const i7 = i6 + stride
  const s0 = d[i]! + d[i7]!
  const d0 = d[i]! - d[i7]!
  const s1 = d[i1]! + d[i6]!
  const d1 = d[i1]! - d[i6]!
  const s2 = d[i2]! + d[i5]!
  const d2 = d[i2]! - d[i5]!
  const s3 = d[i3]! + d[i4]!
  const d3 = d[i3]! - d[i4]!

  const e0 = s0 + s3
  const e3 = s0 - s3
  const e1 = s1 + s2
  const turned = (s1 - s2 + e3) * 0.707106781
  d[i] = e0 + e1
  d[i4] = e0 - e1
  d[i2] = e3 + turned
  d[i6] = e3 - turned

  const o0 = d3 + d2
  const o2 = d1 + d0
  const z5 = (o0 - o2) * 0.382683433
  const z2 = 0.5411961 * o0 + z5
  const z4 = 1.306562965 * o2 + z5
  const z3 = (d2 + d1) * 0.707106781
  const z11 = d0 + z3
  const z13 = d0 - z3
  d[i5] = z13 + z2
  d[i3] = z13 - z2
  d[i1] = z11 + z4
  d[i7] = z11 - z4
}

export class JpegEncoder {
  private readonly head: Uint8Array
  private readonly luma: Float32Array
  private readonly chroma: Float32Array
  private readonly lumaDc = codesOf(LUMA_DC)
  private readonly lumaAc = codesOf(LUMA_AC)
  private readonly chromaDc = codesOf(CHROMA_DC)
  private readonly chromaAc = codesOf(CHROMA_AC)
  private readonly block = new Float32Array(64)
  private readonly levels = new Int32Array(64)
  /** Larger than any picture it can be asked for: a block never takes more than its 64 raw values, twice. */
  private readonly out: Uint8Array
  private at = 0
  private bits = 0
  private held = 0

  /** Width and height are even. */
  constructor(
    private readonly width: number,
    private readonly height: number,
    quality: number,
  ) {
    const luma = scaled(LUMA_STEPS, quality)
    const chroma = scaled(CHROMA_STEPS, quality)
    this.luma = factorsOf(luma)
    this.chroma = factorsOf(chroma)
    this.out = new Uint8Array((width + 16) * (height + 16) * 4)
    const table = (id: number, steps: number[]) => [id, ...ZIGZAG.map(i => steps[i]!)]
    const huffman = (id: number, { counts, symbols }: Huffman) => [id, ...counts, ...symbols]
    const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body]
    this.head = Uint8Array.from([
      ...[0xff, 0xd8],
      ...segment(0xe0, [...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
      ...segment(0xdb, [...table(0, luma), ...table(1, chroma)]),
      ...segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]),
      ...segment(0xc4, [...huffman(0x00, LUMA_DC), ...huffman(0x10, LUMA_AC), ...huffman(0x01, CHROMA_DC), ...huffman(0x11, CHROMA_AC)]),
      ...segment(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0]),
    ])
  }

  /** `y` is width × height, `cb` and `cr` half of it each way. */
  encode(y: Uint8Array, cb: Uint8Array, cr: Uint8Array): Uint8Array<ArrayBuffer> {
    const { width, height, lumaDc, lumaAc, chromaDc, chromaAc } = this
    this.out.set(this.head)
    this.at = this.head.length
    this.bits = 0
    this.held = 0
    let lastY = 0
    let lastCb = 0
    let lastCr = 0
    for (let top = 0; top < height; top += 16) {
      for (let left = 0; left < width; left += 16) {
        lastY = this.encodeBlock(y, width, height, left, top, this.luma, lastY, lumaDc, lumaAc)
        lastY = this.encodeBlock(y, width, height, left + 8, top, this.luma, lastY, lumaDc, lumaAc)
        lastY = this.encodeBlock(y, width, height, left, top + 8, this.luma, lastY, lumaDc, lumaAc)
        lastY = this.encodeBlock(y, width, height, left + 8, top + 8, this.luma, lastY, lumaDc, lumaAc)
        lastCb = this.encodeBlock(cb, width >> 1, height >> 1, left >> 1, top >> 1, this.chroma, lastCb, chromaDc, chromaAc)
        lastCr = this.encodeBlock(cr, width >> 1, height >> 1, left >> 1, top >> 1, this.chroma, lastCr, chromaDc, chromaAc)
      }
    }
    // The last byte is filled with ones.
    this.write(0x7f, 7)
    this.out[this.at++] = 0xff
    this.out[this.at++] = 0xd9
    return this.out.slice(0, this.at) as Uint8Array<ArrayBuffer>
  }

  /** Returns its mean, from which the next block of the same plane is told. */
  private encodeBlock(
    plane: Uint8Array,
    width: number,
    height: number,
    left: number,
    top: number,
    factors: Float32Array,
    last: number,
    dc: Int32Array,
    ac: Int32Array,
  ) {
    const { block, levels } = this
    const inside = left + 8 <= width && top + 8 <= height
    for (let row = 0, i = 0; row < 8; row++) {
      // Past the edge, the last row and column go on.
      const start = Math.min(top + row, height - 1) * width
      if (inside) for (let at = start + left, end = at + 8; at < end; ) block[i++] = plane[at++]! - 128
      else for (let col = 0; col < 8; col++) block[i++] = plane[start + Math.min(left + col, width - 1)]! - 128
    }
    for (let row = 0; row < 64; row += 8) transform(block, row, 1)
    for (let col = 0; col < 8; col++) transform(block, col, 8)
    let end = 0
    for (let i = 0; i < 64; i++) {
      const at = ZIGZAG[i]!
      const value = block[at]! * factors[at]!
      const level = (value + (value < 0 ? -0.5 : 0.5)) | 0
      levels[i] = level
      if (level) end = i
    }

    const mean = levels[0]!
    this.writeLevel(dc, 0, mean - last)
    let zeros = 0
    for (let i = 1; i <= end; i++) {
      const level = levels[i]!
      if (!level) {
        zeros++
        continue
      }
      for (; zeros > 15; zeros -= 16) this.write(ac[0xf0]! >> 5, ac[0xf0]! & 31)
      this.writeLevel(ac, zeros << 4, level)
      zeros = 0
    }
    if (end < 63) this.write(ac[0]! >> 5, ac[0]! & 31)
    return mean
  }

  private writeLevel(codes: Int32Array, prefix: number, level: number) {
    const size = 32 - Math.clz32(level < 0 ? -level : level)
    const code = codes[prefix | size]!
    this.write(code >> 5, code & 31)
    if (size) this.write(level < 0 ? level + (1 << size) - 1 : level, size)
  }

  private write(value: number, length: number) {
    // Never more than 7 bits held and 16 written: it fits in 32.
    let held = (this.held << length) | value
    let bits = this.bits + length
    while (bits >= 8) {
      const byte = (held >> (bits - 8)) & 255
      this.out[this.at++] = byte
      if (byte === 255) this.out[this.at++] = 0
      bits -= 8
    }
    held &= (1 << bits) - 1
    this.held = held
    this.bits = bits
  }
}
