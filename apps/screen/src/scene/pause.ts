/** Lets the rest of the page breathe between two pieces of a long work. */
export const pause = () => new Promise<void>(resolve => setTimeout(resolve))
