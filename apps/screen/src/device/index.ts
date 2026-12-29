/** Everything a view may use to talk to the head unit. Views import from here, never from the files inside. */
export { useDevice } from './device'
export * from './domains/bluetooth'
export * from './domains/display'
export * from './domains/media'
export * from './domains/position'
export * from './domains/projection'
export * from './domains/system'
export * from './domains/wifi'
