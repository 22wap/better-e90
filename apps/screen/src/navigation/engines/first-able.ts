import type { RouteEngine } from '../types'

/** Asks each engine in turn, until one finds a road. */
export function firstAble(...engines: RouteEngine[]): RouteEngine {
  return {
    async route(...request) {
      const failures: unknown[] = []
      for (const engine of engines) {
        try {
          return await engine.route(...request)
        } catch (failure) {
          failures.push(failure)
        }
      }
      throw new AggregateError(failures, 'No engine found a road')
    },
  }
}
