/** The key in a file of `NAME=value` lines, null when there is none. */
export async function readKey(path: string): Promise<string | null> {
  const file = Bun.file(path)
  if (!(await file.exists())) return null
  return /^\s*(?:export\s+)?OPENAI_API_KEY\s*=\s*["']?([^"'\s]+)/m.exec(await file.text())?.[1] ?? null
}
