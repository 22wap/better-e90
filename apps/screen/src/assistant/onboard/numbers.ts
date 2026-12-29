const SMALL = 'zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ')
const TENS: Readonly<Record<string, number>> = { vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 }

/** How many words from the first one make a number, and which: `quatre vingt dix sept` is 97. null when it is not one. */
export function readNumber(words: readonly string[]): { value: number; length: number } | null {
  let thousands = 0
  let value = 0
  let length = 0
  for (const word of words) {
    const small = SMALL.indexOf(word)
    if (/^\d+$/.test(word) && !length) return { value: Number(word), length: 1 }
    if (small >= 0) value += small
    else if (word.startsWith('vingt') && value % 100 === 4) value += 76
    else if (TENS[word]) value += TENS[word]
    else if (/^cents?$/.test(word)) value = Math.max(1, value) * 100
    else if (word === 'mille') {
      thousands = Math.max(1, value) * 1000
      value = 0
    } else if (!(word === 'et' && value && /^(une?|onze)$/.test(words[length + 1] ?? ''))) break
    length++
  }
  return length ? { value: thousands + value, length } : null
}
