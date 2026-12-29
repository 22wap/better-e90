/** Lower case, without accents nor punctuation, one space between words. */
export const plain = (text: string) =>
  text.toLowerCase().replaceAll('œ', 'oe').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
