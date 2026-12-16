import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as media from '../../src/lib/media.ts'

const original = '/media/00000000-0000-4000-8000-000000000001.png'

test('Responsive images: bound transformations to local media and preserve other sources', () => {
  for (const src of [
    '',
    'blob:preview',
    '/images/logo.svg',
    'https://example.com/photo.png',
  ]) {
    assert.deepEqual(media.responsiveImage(src, 'project'), { src })
  }
  assert.deepEqual(
    media.responsiveImage(original.replace('.png', '.gif'), 'project'),
    {
      src: original.replace('.png', '.gif'),
    },
  )
})

test('Responsive images: use bounded modern variants for previews and uncropped icons', () => {
  const preview = media.responsiveImage(original, 'project')
  assert.match(
    preview.src,
    /\/cdn-cgi\/image\/width=768,height=432,fit=cover,quality=80,format=auto\/media\//,
  )
  assert.match(preview.srcSet!, / 480w, .* 768w, .* 1280w$/)
  assert.ok(preview.sizes)
  const icon = media.responsiveImage(original, 'icon')
  assert.match(icon.src, /width=44,height=44,fit=scale-down/)
  assert.equal(icon.srcSet, undefined)
})
