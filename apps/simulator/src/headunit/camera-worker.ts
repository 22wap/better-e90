import { CameraPicture, type View } from './camera-picture'

declare const self: Worker

const picture = new CameraPicture()

self.onmessage = ({ data }: MessageEvent<View>) => {
  const jpeg = picture.draw(data)
  self.postMessage(jpeg, [jpeg.buffer])
}
