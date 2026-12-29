/** Two letters, three digits, two letters: the French plates since 2009. */
const PRESENT = /^([A-Z]{2}) ?(\d{3}) ?([A-Z]{2})$/
const LONGEST = 11

/** As it is written on a plate, however it was typed. Older and foreign ones keep their own spaces. */
export function tidyPlate(typed: string) {
  const bare = typed
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
  return PRESENT.exec(bare)?.slice(1).join('-') ?? bare.slice(0, LONGEST).trim()
}
