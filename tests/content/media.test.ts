import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleImageUpload, serveImage } from '../../src/lib/media-handler.ts'
import { MAX_IMAGE_BYTES, isMediaPath } from '../../src/lib/media.ts'
import type { MediaBucket } from '../../src/lib/media.ts'

import { png, gif, webp, jpeg } from './image-fixtures.ts'

function request(
  body: Uint8Array = png,
  type = 'image/png',
  origin = 'https://example.com',
) {
  return new Request('https://example.com/api/media', {
    method: 'POST',
    headers: { origin, 'Content-Type': type },
    body: new Uint8Array(body),
  })
}
function bucket() {
  const files = new Map<string, Uint8Array>()
  return {
    files,
    put: async (key: string, value: Uint8Array) => {
      files.set(key, value)
    },
    get: async (key: string) => {
      const bytes = files.get(key)
      return bytes
        ? {
            body: new Blob([new Uint8Array(bytes)]).stream(),
            httpEtag: '"test-etag"',
            size: bytes.length,
          }
        : null
    },
  } satisfies MediaBucket & { files: Map<string, Uint8Array> }
}

test('Media: reject cross-origin and unauthenticated uploads before reading or writing', async () => {
  const storage = bucket()
  assert.equal(
    (await handleImageUpload(request(), storage, async () => false)).status,
    401,
  )
  assert.equal(
    (
      await handleImageUpload(
        request(png, 'image/png', 'https://other.example'),
        storage,
        async () => {
          throw new Error('Must not authenticate')
        },
      )
    ).status,
    403,
  )
  assert.equal(storage.files.size, 0)
})

test('Media: reject SVG, fake MIME types and oversized requests', async () => {
  const storage = bucket()
  for (const type of ['image/svg+xml', 'text/html', 'image/jpeg']) {
    assert.equal(
      (await handleImageUpload(request(png, type), storage, async () => true))
        .status,
      415,
    )
  }
  assert.equal(
    (
      await handleImageUpload(
        request(new Uint8Array(MAX_IMAGE_BYTES + 1)),
        storage,
        async () => true,
      )
    ).status,
    413,
  )
  assert.equal(storage.files.size, 0)
})

test('Media: reject truncated image files before writing to storage', async () => {
  const storage = bucket()
  for (const [type, bytes] of [
    ['image/png', [137, 80, 78, 71, 13, 10, 26, 10]],
    ['image/jpeg', [255, 216, 255, 217]],
    ['image/gif', [...Buffer.from('GIF89a')]],
    ['image/webp', [...Buffer.from('RIFF\x04\x00\x00\x00WEBP')]],
  ] as const) {
    const response = await handleImageUpload(
      request(new Uint8Array(bytes), type),
      storage,
      async () => true,
    )
    assert.equal(response.status, 415, type)
  }
  assert.equal(storage.files.size, 0)
})

test('Media: accept real image containers and reject truncated copies', async () => {
  for (const [type, bytes] of [
    ['image/png', png],
    ['image/gif', gif],
    ['image/webp', webp],
    ['image/jpeg', jpeg],
  ] as const) {
    assert.equal(
      (
        await handleImageUpload(
          request(bytes, type),
          bucket(),
          async () => true,
        )
      ).status,
      201,
      type,
    )
    assert.equal(
      (
        await handleImageUpload(
          request(bytes.slice(0, -1), type),
          bucket(),
          async () => true,
        )
      ).status,
      415,
      type,
    )
  }
})

test('Media: upload generates an immutable same-origin image path and serves bytes with safe headers', async () => {
  const storage = bucket()
  const response = await handleImageUpload(request(), storage, async () => true)
  assert.equal(response.status, 201)
  const { src } = await response.json()
  assert.equal(isMediaPath(src), true)
  const image = await serveImage(
    new Request(`https://example.com${src}`),
    src.slice('/media/'.length),
    storage,
  )
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(
    image.headers.get('cache-control'),
    'public, max-age=31536000, immutable',
  )
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), png)
  const cached = await serveImage(
    new Request(`https://example.com${src}`, {
      headers: { 'If-None-Match': '"test-etag"' },
    }),
    src.slice('/media/'.length),
    storage,
  )
  assert.equal(cached.status, 304)
})

test('Media: missing binding, invalid paths and storage failures are explicit and sanitized', async () => {
  assert.equal(
    (await handleImageUpload(request(), undefined, async () => true)).status,
    503,
  )
  assert.equal(
    (
      await serveImage(
        new Request('https://example.com/media/x'),
        '../secret',
        bucket(),
      )
    ).status,
    404,
  )
  const failing = {
    ...bucket(),
    put: async () => {
      throw new Error('private credentials')
    },
  }
  const result = await handleImageUpload(request(), failing, async () => true)
  assert.equal(result.status, 503)
  assert.doesNotMatch(await result.text(), /private credentials/)
  for (const path of [
    'https://drive.google.com/a',
    '/media/../../secret',
    '/media/file.svg',
    '//example.com/img.png',
  ])
    assert.equal(isMediaPath(path), false)
})
