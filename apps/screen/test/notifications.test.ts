import { expect, test } from 'bun:test'
import { describeOpen } from '../src/notifications/openings'
import { createQueue, MAX_VISIBLE, type Notice } from '../src/notifications/queue'

const warning = (id: string, text = id): Notice => ({ id, severity: 'warning', text, lasting: 10, silence: 600 })
const stop = (id: string): Notice => ({ id, severity: 'stop', text: id, lasting: null, silence: 0 })
const texts = (notices: Notice[]) => notices.map(({ text }) => text)

test('a warning leaves after its time and does not come back while it is still true', () => {
  const queue = createQueue()
  queue.sync([warning('bulb')], 0)
  expect(texts(queue.visible(9))).toEqual(['bulb'])
  expect(queue.nextEnd(9)).toBe(10)
  queue.sync([warning('bulb')], 11)
  expect(queue.visible(11)).toEqual([])
  expect(queue.nextEnd(11)).toBe(Infinity)
})

test('a warning that flickers, or comes back after a lost link, is told once', () => {
  const queue = createQueue()
  queue.sync([warning('bulb')], 0)
  queue.sync([], 2)
  expect(queue.visible(2)).toEqual([])
  queue.sync([warning('bulb')], 3)
  expect(queue.visible(3)).toEqual([])
  queue.sync([], 700)
  queue.sync([warning('bulb')], 701)
  expect(texts(queue.visible(701))).toEqual(['bulb'])
})

test('a notice that changes is updated in place, without a new start', () => {
  const queue = createQueue()
  queue.sync([warning('windows', 'one')], 0)
  queue.sync([warning('windows', 'two')], 6)
  expect(texts(queue.visible(6))).toEqual(['two'])
  expect(queue.visible(10)).toEqual([])
})

test('an order to stop stays until it is gone, comes first, and is told again each time', () => {
  const queue = createQueue()
  queue.sync([warning('bulb'), stop('oil')], 0)
  expect(texts(queue.visible(1))).toEqual(['oil', 'bulb'])
  queue.sync([warning('bulb'), stop('oil')], 5000)
  expect(texts(queue.visible(5000))).toEqual(['oil'])
  queue.sync([], 5001)
  expect(queue.visible(5001)).toEqual([])
  queue.sync([stop('oil')], 5002)
  expect(texts(queue.visible(5002))).toEqual(['oil'])
})

test('an order to stop makes way for its telltale, and is back as soon as nothing else says it', () => {
  const queue = createQueue()
  queue.sync([{ ...stop('belt'), lasting: 10 }], 0)
  expect(queue.visible(11)).toEqual([])
  queue.sync([stop('belt')], 20)
  expect(texts(queue.visible(20))).toEqual(['belt'])
  queue.sync([{ ...stop('belt'), lasting: 10 }], 30)
  expect(queue.visible(30)).toEqual([])
})

test('a burst shows the most severe only, and never parades afterwards', () => {
  const queue = createQueue()
  queue.sync([warning('a'), warning('b'), warning('c'), warning('d'), stop('oil')], 0)
  expect(texts(queue.visible(0))).toEqual(['oil', 'a', 'b'])
  expect(queue.visible(0)).toHaveLength(MAX_VISIBLE)
  expect(texts(queue.visible(11))).toEqual(['oil'])
})

test('an event outlives the next change of what is true, and can be sent away', () => {
  const queue = createQueue()
  queue.push(warning('phone'), 0)
  queue.sync([], 1)
  expect(texts(queue.visible(1))).toEqual(['phone'])
  queue.dismiss('phone')
  expect(queue.visible(2)).toEqual([])
})

test('what is open is said in one line', () => {
  expect(describeOpen(['porte conducteur'])).toBe('Porte conducteur ouverte')
  expect(describeOpen(['coffre'])).toBe('Coffre ouvert')
  expect(describeOpen(['porte conducteur', 'coffre'])).toBe('Ouvert : porte conducteur, coffre')
  expect(describeOpen(['porte conducteur', 'capot', 'coffre'])).toBe('Ouvert : porte conducteur, capot et 1\u00a0autre')
})
