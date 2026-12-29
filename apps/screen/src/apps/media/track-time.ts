const two = (value: number) => String(value).padStart(2, '0')

/** 3:07, or 1:02:09 past the hour. */
export function trackTime(seconds: number) {
  const whole = Math.floor(seconds)
  const minutes = Math.floor(whole / 60)
  return minutes < 60 ? `${minutes}:${two(whole % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(whole % 60)}`
}
