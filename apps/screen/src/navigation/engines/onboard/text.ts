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
export const fullWords = (word: string) => (FULL_WORDS[word] ?? ordinal(word)).split(' ')

export const wordsOf = (text: string) => (plain(text).match(/[a-z0-9]+/g) ?? []).flatMap(fullWords)

/** The words worth indexing: all of them when all are silent. */
export function telling(words: string[]) {
  const told = words.filter(word => !SILENT.has(word))
  return told.length ? told : words
}

/** Whether a text is a word, or the beginning of one when `typing`, give or take so many letters wrong, missing, added or swapped. */
export function nearlySame(text: string, word: string, typing: boolean, mistakes: number, at = 0, wordAt = 0): boolean {
  while (at < text.length && text[at] === word[wordAt]) {
    at++
    wordAt++
  }
  if (at === text.length) return typing || word.length - wordAt <= mistakes
  if (!mistakes) return false
  const next = (step: number, wordStep: number) => nearlySame(text, word, typing, mistakes - 1, at + step, wordAt + wordStep)
  return next(1, 1) || next(1, 0) || next(0, 1) || (text[at] === word[wordAt + 1] && text[at + 1] === word[wordAt] && next(2, 2))
}
