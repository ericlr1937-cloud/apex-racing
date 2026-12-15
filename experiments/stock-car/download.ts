import type { Model } from './garage'

export type Progress = (phase: 'cache' | 'network' | 'mirror' | 'decode', loaded: number) => void
const installed = new Set<string>()
export const cached = (item: Model) => installed.has(item.digest)
let database: Promise<IDBDatabase> | undefined

function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('apex-models', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('cars')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(Error('Storage blocked'))
  }))
}
async function store<V>(action: (store: IDBObjectStore) => IDBRequest<V>, write = false) {
  const db = await open()
  return new Promise<V>((resolve, reject) => {
    const tx = db.transaction('cars', write ? 'readwrite' : 'readonly')
    const req = action(tx.objectStore('cars'))
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}
export async function scanCache() {
  try {
    const keys = await store((s) => s.getAllKeys())
    for (const key of keys) installed.add(String(key))
  } catch {
    /* storage unavailable */
  }
}
async function matches(model: Model, bytes: ArrayBuffer) {
  if (bytes.byteLength !== model.size || new DataView(bytes).getUint32(0, true) !== 0x46546c67) return false
  if (!crypto.subtle) return true // same-origin files only on insecure LAN connections
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') === model.digest
}

async function stream(
  url: string,
  model: Model,
  signal: AbortSignal | undefined,
  remote: boolean,
  onBytes: (n: number) => void
) {
  const request = new AbortController()
  const cancel = () => request.abort()
  signal?.throwIfAborted()
  signal?.addEventListener('abort', cancel, { once: true })
  // Timeout is measured from the last chunk, not the start of a large transfer.
  let timer = window.setTimeout(cancel, remote ? 6000 : 20000)
  try {
    const res = await fetch(url, {
      signal: request.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!res.ok || !res.body) throw Error('HTTP ' + res.status)
    const reader = res.body.getReader()
    const data = new Uint8Array(model.size)
    let offset = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      clearTimeout(timer)
      timer = window.setTimeout(cancel, remote ? 6000 : 20000)
      if (offset + value.length > data.length) throw Error('Size mismatch')
      data.set(value, offset)
      onBytes((offset += value.length))
    }
    if (offset !== data.length || !(await matches(model, data.buffer)))
      throw Error('Model integrity check failed')
    return data
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
    cancel()
  }
}
export async function download(model: Model, signal?: AbortSignal, progress?: Progress) {
  const key = model.digest
  if (crypto.subtle) {
    const stored = await store((s) => s.get(key)).catch(() => null)
    signal?.throwIfAborted()
    if (stored instanceof ArrayBuffer && (await matches(model, stored))) {
      installed.add(key)
      progress?.('cache', model.size)
      return new Uint8Array(stored)
    }
    installed.delete(key)
  }
  const primary = crypto.subtle ? model.remote : undefined
  const get = (url: string, remote: boolean) => {
    const report = (n: number) => progress?.(primary && !remote ? 'mirror' : 'network', n)
    report(0)
    return stream(url, model, signal, remote, report)
  }
  const data = primary
    ? await get(primary, true).catch(() => {
        signal?.throwIfAborted()
        return get(model.file, false)
      })
    : await get(model.file, false)
  signal?.throwIfAborted()
  if (crypto.subtle) {
    try {
      await store((s) => s.put(data.buffer, key), true)
      installed.add(key)
    } catch {
      /* A full disk or a private window must not block driving. */
    }
  }
  return data
}
