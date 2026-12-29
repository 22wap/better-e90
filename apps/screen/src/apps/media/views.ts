/** The pages of the music. The last two need Spotify: without it, they show the first one. */
export const mediaViews = [
  { view: 'player', label: 'Lecture' },
  { view: 'queue', label: 'À suivre' },
  { view: 'library', label: 'Playlists' },
] as const

export type MediaView = (typeof mediaViews)[number]['view']
