import type { RearCamera } from '@e90/protocol'
import { createFrameReader } from './mjpeg'
import type { OpenSource, SourceEvents } from './supervisor'

/** Puts in place the element that carries the picture, once it has one to show. `width` and `height`: what the camera gives. */
export type Show = (element: HTMLElement, width: number, height: number) => void

export const sourceOf = (camera: RearCamera, show: Show) => (camera.kind === 'stream' ? streamSource(camera.address, show) : inputSource(camera.name, show))

/** Reads the pictures one by one, which tells when they stop. A camera that does not let the page read it is left to the browser. */
function streamSource(address: string, show: Show): OpenSource {
  /** The camera has let the page read it once: a later failure is not a refusal. */
  let readable = false

  return events => {
    const aborter = new AbortController()
    let closeImage: (() => void) | undefined

    async function read() {
      const response = await fetch(address, { signal: aborter.signal, cache: 'no-store' }).catch(() => null)
      if (aborter.signal.aborted) return
      if (!response) {
        if (readable) events.failed()
        else closeImage = openImage(address, show, events)
        return
      }
      readable = true
      const cut = createFrameReader(response.headers.get('content-type'))
      if (!response.ok || !response.body || !cut) return events.failed()
      const draw = painter(show, events, aborter.signal)
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return events.failed()
        cut(value, picture => draw(new Blob([picture], { type: 'image/jpeg' })))
      }
    }

    read().catch(() => events.failed())
    return () => {
      aborter.abort()
      closeImage?.()
    }
  }
}

/** Decodes away from the main thread, one picture at a time. Those that come meanwhile are skipped, all but the last: late is worse than missing. */
function painter(show: Show, events: SourceEvents, signal: AbortSignal) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('bitmaprenderer')!
  let next: Blob | null = null
  let busy = false

  async function paint() {
    busy = true
    while (next) {
      const picture = next
      next = null
      // One that arrived damaged does not count as a picture.
      const bitmap = await createImageBitmap(picture).catch(() => null)
      if (signal.aborted) {
        bitmap?.close()
        return
      }
      if (!bitmap) continue
      const { width, height } = bitmap
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
      context.transferFromImageBitmap(bitmap)
      show(canvas, width, height)
      events.frame()
    }
    busy = false
  }

  return (picture: Blob) => {
    next = picture
    if (!busy) void paint()
  }
}

function openImage(address: string, show: Show, events: SourceEvents) {
  const image = new Image()
  image.onload = () => {
    show(image, image.naturalWidth, image.naturalHeight)
    events.unchecked()
  }
  image.onerror = () => events.failed()
  image.src = address
  return () => {
    image.onload = image.onerror = null
    // Taking it off the page is not enough to end the stream.
    image.src = ''
  }
}

const SIZE = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }

function inputSource(name: string, show: Show): OpenSource {
  /** Asked once, however long the driver takes to answer. */
  let allowed: Promise<void> | null = null

  /** The names are only told once a camera has been allowed. */
  async function allow() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true })
    end(stream)
  }

  const list = async () => (await navigator.mediaDevices.enumerateDevices()).filter(({ kind }) => kind === 'videoinput')

  async function find() {
    let cameras = await list()
    if (cameras.some(({ label }) => !label)) {
      allowed ??= allow().finally(() => (allowed = null))
      await allowed
      cameras = await list()
    }
    return cameras.find(({ label }) => label === name) ?? cameras.find(({ label }) => label.toLowerCase().includes(name.toLowerCase()))
  }

  return events => {
    const video = document.createElement('video')
    video.muted = true
    let stream: MediaStream | null = null
    let closed = false

    function onFrame() {
      if (closed) return
      show(video, video.videoWidth, video.videoHeight)
      events.frame()
      video.requestVideoFrameCallback(onFrame)
    }

    async function start() {
      const camera = await find()
      if (closed) return
      if (!camera) return events.failed()
      const opened = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: camera.deviceId }, ...SIZE } })
      if (closed) return end(opened)
      stream = opened
      stream.getVideoTracks()[0]!.onended = () => events.failed()
      video.srcObject = stream
      // Before it is on the page, a video does not always tell about its frames.
      video.onloadeddata = onFrame
      await video.play()
    }

    start().catch(() => events.failed())
    return () => {
      closed = true
      if (stream) end(stream)
      video.srcObject = null
    }
  }
}

const end = (stream: MediaStream) => stream.getTracks().forEach(track => track.stop())
