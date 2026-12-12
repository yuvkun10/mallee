/**
 * Worker-preview bootstrap: the one module preview.html adds ahead of the
 * stock entry tag. The runtime's optional source stage owns the pre-Cordis
 * chooser; the unchanged Host connector then owns the Worker handshake.
 * Everything after those calls is the served startup chain verbatim.
 */
import DshWorker from '@deepseek-ai/dsh-experimental-webworker-runtime/worker?worker'
import {
  chooseWorkerHostSource, connectWorkerHost, IMAGE_FILE_NAME,
} from '@deepseek-ai/dsh-experimental-webworker-runtime/client'

// Static hosts can automatically decode .gz files before the worker reads them.
const image = document.documentElement.hasAttribute('data-mallee-tools')
  ? 'preview/vfs-image.bin' : `preview/${IMAGE_FILE_NAME}`
const source = await chooseWorkerHostSource({ image })
const worker = new DshWorker({ name: 'dsh-host' })
if (document.documentElement.hasAttribute('data-mallee-tools')) {
  worker.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type !== 'mallee-inference' || !event.ports[0]) return
    event.stopImmediatePropagation()
    window.dispatchEvent(new CustomEvent('mallee-model', {
      detail: { port: event.ports[0], messages: event.data.messages },
    }))
  })
}
await connectWorkerHost(worker, { image, overlays: source.overlays })
