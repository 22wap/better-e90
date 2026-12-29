import { afterEach, beforeEach, expect, test } from 'bun:test'
import { effectScope, type EffectScope } from 'vue'
import type { Place } from '../src/navigation'
import { createPlaceSearch } from '../src/plan/place-search'

const named = (name: string): Place => ({ name, detail: null, longitude: 2.35, latitude: 48.85 })

let scope: EffectScope
beforeEach(() => void (scope = effectScope()))
afterEach(() => scope.stop())

/** Each question waits until the test answers it. */
function searching() {
  const picked: string[] = []
  const asked = new Map<string, PromiseWithResolvers<Place[]>>()
  const find = (text: string) => {
    const answer = Promise.withResolvers<Place[]>()
    asked.set(text, answer)
    return answer.promise
  }
  const search = scope.run(() => createPlaceSearch(find, place => picked.push(place.name)))!
  return {
    ...search,
    picked,
    async type(text: string) {
      search.text.value = text
      await Bun.sleep(60)
      return asked.get(text)!
    },
  }
}

test('the first result is that of the text as it is, even asked for before its answer', async () => {
  const { type, picked, pickFirst } = searching()
  ;(await type('12 rue A')).resolve([named('12 Rue A')])
  await Bun.sleep(0)
  const next = await type('12 rue B')
  pickFirst()
  expect(picked).toEqual([])
  next.resolve([named('12 Rue B')])
  await Bun.sleep(0)
  expect(picked).toEqual(['12 Rue B'])
})

test('typing on forgets the choice asked for', async () => {
  const { type, picked, pickFirst } = searching()
  await type('12 rue')
  pickFirst()
  ;(await type('12 rue B')).resolve([named('12 Rue B')])
  await Bun.sleep(0)
  expect(picked).toEqual([])
})

test('a failed search leaves nothing to choose', async () => {
  const { type, picked, pickFirst, failed } = searching()
  ;(await type('12 rue A')).resolve([named('12 Rue A')])
  await Bun.sleep(0)
  ;(await type('12 rue B')).reject(new Error('offline'))
  await Bun.sleep(0)
  pickFirst()
  expect(failed.value).toBe(true)
  expect(picked).toEqual([])
})
