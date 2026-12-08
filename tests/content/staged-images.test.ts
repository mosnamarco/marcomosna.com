import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultContent } from '../../src/data/default-content.ts'
import { prepareImageSave } from '../../src/lib/staged-images.ts'
import { InputError } from '../../src/lib/input-error.ts'

const path = '/media/00000000-0000-4000-8000-000000000001.png'

test('Image save: validate before uploading and ignore removed selections', async () => {
  const pending = new Map([
    [
      'blob:selected',
      { file: new File(['image'], 'portrait.png', { type: 'image/png' }) },
    ],
    [
      'blob:removed',
      { file: new File(['old'], 'old.png', { type: 'image/png' }) },
    ],
  ])
  let uploads = 0
  const upload = async () => {
    uploads++
    return path
  }
  const draft = structuredClone(defaultContent)
  draft.header.imageUrl = 'blob:selected'
  draft.header.imageAlt = ''
  await assert.rejects(prepareImageSave(draft, pending, upload), /description/)
  assert.equal(uploads, 0)
  draft.header.imageAlt = 'Portrait'
  const result = await prepareImageSave(draft, pending, upload)
  assert.equal(uploads, 1)
  assert.equal(result.header.imageUrl, path)
  assert.equal(draft.header.imageUrl, 'blob:selected')
  await prepareImageSave(draft, pending, upload)
  assert.equal(uploads, 1, 'Retry must reuse a successful upload')
})

test('Image save: preserve selections when an upload fails and retry only unfinished files', async () => {
  const draft = structuredClone(defaultContent)
  draft.header.imageUrl = 'blob:first'
  draft.header.imageAlt = 'Portrait'
  draft.projects[0].imageUrl = 'blob:second'
  draft.projects[0].imageAlt = 'Project'
  const pending = new Map([
    ['blob:first', { file: new File(['first'], 'first.png') }],
    ['blob:second', { file: new File(['second'], 'second.png') }],
  ])
  await assert.rejects(
    prepareImageSave(draft, pending, async (file) => {
      if (file.name === 'second.png') throw new Error('Upload failed')
      return path
    }),
    /Upload failed/,
  )
  const result = await prepareImageSave(draft, pending, async (file) => {
    assert.equal(file.name, 'second.png')
    return path
  })
  assert.equal(result.header.imageUrl, path)
  assert.equal(result.projects[0].imageUrl, path)
  assert.equal(draft.projects[0].imageUrl, 'blob:second')
})

test('Image save: reject decoder failures and release successfully decoded bitmaps', async () => {
  const { checkImageDecodes } = await import('../../src/lib/image-integrity.ts')
  const file = new File(['invalid'], 'broken.png', { type: 'image/png' })
  await assert.rejects(
    checkImageDecodes(file, async () => {
      throw new Error('Bad pixels')
    }),
    (error: unknown) =>
      error instanceof InputError && /could not be decoded/.test(error.message),
  )
  let closed = false
  await checkImageDecodes(file, async () => ({
    width: 1,
    height: 1,
    close: () => {
      closed = true
    },
  }))
  assert.equal(closed, true)
  closed = false
  await assert.rejects(
    checkImageDecodes(file, async () => ({
      width: 0,
      height: 1,
      close: () => {
        closed = true
      },
    })),
    /could not be decoded/,
  )
  assert.equal(closed, true)
})
