/** Paints this car was sold in (E90, 2005 to 2011), with the maker's codes. Screen colours are close guesses, meant for the 3D car. */
export const paints = [
  { name: 'Alpine White', code: '300', colour: '#e9ebe6' },
  { name: 'Titan Silver', code: '354', colour: '#a9adb0' },
  { name: 'Space Grey', code: 'A52', colour: '#5a5e63' },
  { name: 'Sparkling Graphite', code: 'A22', colour: '#2b2e33' },
  { name: 'Black Sapphire', code: '475', colour: '#0d0f13' },
  { name: 'Platinum Bronze', code: 'A53', colour: '#7d7061' },
  { name: 'Deep Sea Blue', code: 'A76', colour: '#1a2440' },
  { name: 'Montego Blue', code: 'A51', colour: '#1f4a78' },
  { name: 'Le Mans Blue', code: '381', colour: '#123c8c' },
  { name: 'Barbera Red', code: 'A39', colour: '#5c1220' },
  { name: 'Crimson Red', code: 'A61', colour: '#a81714' },
] as const

export const paintName = (colour: string) => paints.find(paint => paint.colour === colour)?.name ?? 'Couleur libre'

/** Hue in degrees, the two others in %. */
export type Hsl = { hue: number; saturation: number; lightness: number }

export function toHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const spread = max - Math.min(r, g, b)
  const lightness = max - spread / 2
  if (!spread) return { hue: 0, saturation: 0, lightness: Math.round(lightness * 100) }
  const sixth = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4
  return {
    hue: Math.round(sixth * 60),
    saturation: Math.round((spread / (1 - Math.abs(2 * lightness - 1))) * 100),
    lightness: Math.round(lightness * 100),
  }
}

export function toHex({ hue, saturation, lightness }: Hsl) {
  const light = lightness / 100
  const reach = (saturation / 100) * Math.min(light, 1 - light)
  const channel = (offset: number) => {
    const at = (offset + hue / 30) % 12
    const level = light - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1))
    return Math.round(level * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}
