/** How names are compared. The build script and the search must agree: rebuild the index after a change here. */

/** Words that say nothing: they are neither indexed nor asked for. */
const SILENT = new Set('de du des d la le les l a au aux et en sur sous s lez arrondissement cedex'.split(' '))

const FULL_WORDS: Record<string, string> = {
  all: 'allee',
  av: 'avenue',
  ave: 'avenue',
  bd: 'boulevard',
  bld: 'boulevard',
  blvd: 'boulevard',
  boul: 'boulevard',
  cap: 'capitaine',
  cc: 'centre commercial',
  cdt: 'commandant',
  ch: 'chemin',
  che: 'chemin',
  chem: 'chemin',
  col: 'colonel',
  crs: 'cours',
  ctre: 'centre',
  dr: 'docteur',
  fbg: 'faubourg',
  fg: 'faubourg',
  gal: 'general',
  gd: 'grand',
  gde: 'grande',
  hop: 'hopital',
  ier: '1e',
  imp: 'impasse',
  lt: 'lieutenant',
  mal: 'marechal',
  nd: 'notre dame',
  pass: 'passage',
  pdt: 'president',
  pl: 'place',
  pr: 'professeur',
  pte: 'porte',
  res: 'residence',
  rte: 'route',
  sgt: 'sergent',
  sq: 'square',
  st: 'saint',
  ste: 'sainte',
  sts: 'saints',
}

export const isSilent = (word: string) => SILENT.has(word)

/** Lower case, without accents. */
export const plain = (text: string) =>
  text.toLowerCase().replaceAll('œ', 'oe').replaceAll('æ', 'ae').normalize('NFD').replace(/\p{M}/gu, '')

/** 1er, 2e, 3ème, 4eme: all written the same way. */
const ordinal = (word: string) => word.replace(/^(\d+)(?:er|ere|e|eme|ieme|nd|nde)$/, '$1e')

/** A word of a plain text as the index knows it: one word, sometimes two. */
export function fullWords(word: string, first: boolean): string[] {
  if (first && word === 'r') return ['rue']
  return (FULL_WORDS[word] ?? ordinal(word)).split(' ')
}

export const wordsOf = (text: string) => (plain(text).match(/[a-z0-9]+/g) ?? []).flatMap((word, at) => fullWords(word, at === 0))

/** The words worth indexing: all of them when all are silent. */
export function telling(words: string[]) {
  const told = words.filter(word => !SILENT.has(word))
  return told.length ? told : words
}

/** Whether a text is a word, or the beginning of one when `typing`, give or take one letter wrong, missing, added or swapped. */
export function nearlySame(text: string, word: string, typing: boolean) {
  const same = (from: number, wordFrom: number) =>
    typing ? word.startsWith(text.slice(from), wordFrom) : text.length - from === word.length - wordFrom && text.endsWith(word.slice(wordFrom))
  const gap = text.length - word.length
  if (gap > 1 || (!typing && gap < -1)) return false
  let at = 0
  while (at < text.length && text.charCodeAt(at) === word.charCodeAt(at)) at++
  return (
    same(at + 1, at + 1) ||
    same(at + 1, at) ||
    same(at, at + 1) ||
    (text[at] === word[at + 1] && text[at + 1] === word[at] && same(at + 2, at + 2))
  )
}
