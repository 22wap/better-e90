import { useDevice } from '../device'

export const useSystem = () => ({ system: useDevice().topic('system') })
