import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  discardExternalImages,
  validateContent,
} from '../../src/lib/content.ts'

const uploadedImage = '/media/89ba869b-29ca-4462-8c4a-1956e968eecf.png'

const content = () => ({
  revision: 1,
  header: {
    imageUrl: uploadedImage,
    imageAlt: 'Marco outdoors',
    caption: '',
  },
  projects: [
    {
      id: '89ba869b-29ca-4462-8c4a-1956e968eecf',
      title: ' Internal tool ',
      summary: 'Summary',
      contribution: 'Built it',
      imageUrl: '',
      imageAlt: '',
      linkLabel: 'Internal tool',
      linkUrl: '',
      technologies: [{ name: 'React', icon: uploadedImage }],
    },
  ],
})

test('Content: preserves internal projects, technology order, and an empty project list', () => {
  const result = validateContent(content())
  assert.equal(result.projects[0].title, 'Internal tool')
  assert.equal(result.projects[0].linkUrl, '')
  assert.deepEqual(result.projects[0].technologies, [
    { name: 'React', icon: uploadedImage },
  ])
  assert.deepEqual(validateContent({ ...content(), projects: [] }).projects, [])
})

test('Content: rejects unsafe URLs in every rendered URL field', () => {
  for (const url of [
    'javascript:alert(1)',
    'data:image/svg+xml,test',
    '//example.com/a',
    'https://user:password@example.com/a',
  ]) {
    const value = content()
    value.header.imageUrl = url
    assert.throws(() => validateContent(value))
    for (const key of ['imageUrl', 'linkUrl'] as const) {
      const projectValue = content()
      projectValue.projects[0][key] = url
      assert.throws(() => validateContent(projectValue))
    }
    const technologyValue = content()
    technologyValue.projects[0].technologies[0].icon = url
    assert.throws(() => validateContent(technologyValue))
  }
})

test('Content: rejects missing alt text, duplicate IDs, duplicate technologies and oversized input', () => {
  const value = content()
  assert.throws(() =>
    validateContent({ ...value, header: { ...value.header, imageAlt: '' } }),
  )
  assert.throws(() =>
    validateContent({
      ...value,
      projects: [value.projects[0], value.projects[0]],
    }),
  )
  assert.throws(() => validateContent({ ...value, revision: -1 }))
  assert.throws(() => validateContent({ ...value, revision: 1.5 }))
  value.projects[0].technologies.push({
    name: 'react',
    icon: uploadedImage,
  })
  assert.throws(() => validateContent(value))
  value.projects[0].technologies = []
  value.projects[0].imageUrl = uploadedImage
  assert.throws(() => validateContent(value))
  value.projects[0].imageAlt = 'Preview'
  value.projects[0].title = 'x'.repeat(201)
  assert.throws(() => validateContent(value))
  for (const input of [null, [], {}, { ...content(), projects: 'wrong' }]) {
    assert.throws(() => validateContent(input))
  }
})

test('Content: rejects external images but preserves project website URLs and optional icons', () => {
  const value = content()
  value.projects[0].linkUrl = 'https://example.com/project'
  value.projects[0].technologies[0].icon = ''
  assert.equal(
    validateContent(value).projects[0].linkUrl,
    'https://example.com/project',
  )
  value.header.imageUrl = 'https://example.com/image.png'
  assert.throws(() => validateContent(value), /External image URLs/)
  value.projects[0].imageUrl = 'https://example.com/preview.png'
  value.projects[0].technologies[0].icon = 'https://example.com/icon.png'
  const migrated = discardExternalImages(value)
  assert.equal(migrated.header.imageUrl, '')
  assert.equal(migrated.projects[0].imageUrl, '')
  assert.equal(migrated.projects[0].technologies[0].icon, '')
  assert.equal(migrated.projects[0].linkUrl, 'https://example.com/project')
  assert.equal(value.header.imageUrl, 'https://example.com/image.png')
})
