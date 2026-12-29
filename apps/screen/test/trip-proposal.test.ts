import { expect, test } from 'bun:test'
import { ANSWER_MS, createStartQuestion, usualWay, type ProposalInput, type Usual } from '../src/navigation/trip-proposal'

/** Metres north of a point in Lyon. */
const at = (metres: number) => ({ longitude: 4.85, latitude: 45.75 + metres / 111_195 })

/** Just unlocked near home: the screen is lit, the ignition off. */
function parkedAtHome(changes: Partial<ProposalInput> = {}) {
  const gone: Usual[] = []
  const machine = createStartQuestion(to => gone.push(to))
  const input: ProposalInput = { ignition: false, parked: true, visible: true, guided: false, way: 'work', startsAlone: false, ...changes }
  let now = 0
  machine.update(input, now)
  const change = (next: Partial<ProposalInput>, seconds = 0) => {
    now += seconds * 1000
    return machine.update(Object.assign(input, next), now)?.to ?? null
  }
  return { ...machine, gone, change, ignite: () => change({ ignition: true }) }
}

test('near one of the two, the other is proposed; elsewhere nothing is', () => {
  const [home, work] = [at(0), at(9000)]
  expect(usualWay(at(300), home, work)).toBe('work')
  expect(usualWay(at(8800), home, work)).toBe('home')
  expect(usualWay(at(4000), home, work)).toBeNull()
})

test('home and work a few streets apart are told from each other, and the middle is neither', () => {
  const [home, work] = [at(0), at(450)]
  expect(usualWay(at(60), home, work)).toBe('work')
  expect(usualWay(at(390), home, work)).toBe('home')
  expect(usualWay(at(225), home, work)).toBeNull()
  expect(usualWay(home, home, home)).toBeNull()
})

test('proposed when the ignition comes on, however long after the car was unlocked, then gone after its time', () => {
  const car = parkedAtHome()
  expect(car.change({}, 120)).toBeNull()
  expect(car.ignite()).toBe('work')
  expect(car.change({}, 19.9)).toBe('work')
  expect(car.change({}, 0.1)).toBeNull()
  expect(car.change({ parked: false }, 5)).toBeNull()
  expect(car.gone).toEqual([])
})

test('with the ignition already on, proposed once the starting animation is over', () => {
  const car = parkedAtHome({ ignition: true, visible: false })
  expect(car.change({ visible: true }, 5)).toBe('work')
})

test('without an answer the trip starts, when the driver chose so', () => {
  const car = parkedAtHome({ startsAlone: true })
  car.ignite()
  expect(car.change({}, ANSWER_MS / 1000)).toBeNull()
  expect(car.gone).toEqual(['work'])
})

test('a refusal holds until the next start, whatever the screen and the link do', () => {
  const car = parkedAtHome({ startsAlone: true })
  car.ignite()
  car.refuse()
  expect(car.change({ visible: false }, 5)).toBeNull()
  expect(car.change({ visible: true }, 5)).toBeNull()
  expect(car.change({ ignition: null }, 5)).toBeNull()
  expect(car.change({ ignition: true }, 5)).toBeNull()

  // At work: switched off, nothing; back on, the way home.
  expect(car.change({ ignition: false, way: 'home' }, 1800)).toBeNull()
  expect(car.ignite()).toBe('home')
  expect(car.gone).toEqual([])
})

test('accepting starts the trip once', () => {
  const car = parkedAtHome()
  car.ignite()
  car.accept()
  car.accept()
  expect(car.change({}, 60)).toBeNull()
  expect(car.gone).toEqual(['work'])
})

test('a destination set in the meantime ends it for good', () => {
  const car = parkedAtHome()
  car.ignite()
  expect(car.change({ guided: true }, 3)).toBeNull()
  expect(car.change({ guided: false }, 3)).toBeNull()
})

test('a screen that wakes up late still proposes on the move, but not far from both', () => {
  const near = parkedAtHome({ way: undefined })
  near.ignite()
  expect(near.change({ parked: false }, 4)).toBeNull()
  expect(near.change({ way: 'work' }, 2)).toBe('work')
  // Leaving the neighbourhood does not take the question away.
  expect(near.change({ way: null }, 10)).toBe('work')

  const far = parkedAtHome({ way: null })
  far.ignite()
  expect(far.change({ parked: false }, 60)).toBeNull()
  expect(far.change({ way: 'home' }, 600)).toBeNull()
})

test('the ignition switched off takes the question away before it answers itself', () => {
  const car = parkedAtHome({ startsAlone: true })
  car.ignite()
  expect(car.change({ ignition: false }, 10)).toBeNull()
  expect(car.change({}, 30)).toBeNull()
  expect(car.gone).toEqual([])
})

test('covered by an app, the question comes back with all its time', () => {
  const car = parkedAtHome({ startsAlone: true })
  car.ignite()
  expect(car.change({ visible: false }, 10)).toBeNull()
  expect(car.change({}, 60)).toBeNull()
  expect(car.change({ visible: true }, 1)).toBe('work')
  expect(car.change({}, 19)).toBe('work')
  expect(car.gone).toEqual([])
})
