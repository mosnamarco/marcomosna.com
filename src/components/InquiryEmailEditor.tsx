import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlocker } from '@tanstack/react-router'
import SectionDivider from './SectionDivider'
import ImageUpload from './ImageUpload'
import EmailMessageEditor from './EmailMessageEditor'
import {
  loadInquiryTemplate,
  saveInquiryTemplate,
} from '../lib/inquiry-template-functions'
import {
  renderEmailImages,
  validateEmailTemplate,
} from '../lib/inquiry-template'
import type { EmailTemplate } from '../lib/inquiry-template'
import { uploadImage } from '../lib/staged-images'
import type { StagedImage } from '../lib/staged-images'
import { isMediaPath } from '../lib/media'
import { inquiryDetails } from '../lib/inquiry'
import { InputError } from '../lib/input-error'

const placeholder = '/media/00000000-0000-4000-8000-000000000000.png'
const sample = {
  email: 'visitor@example.com',
  projectType: 'A website from scratch',
  projectDetails: 'The visitor’s project details will appear here.',
}

export default function InquiryEmailEditor({
  active = true,
  onDirtyChange,
}: {
  active?: boolean
  onDirtyChange?: (dirty: boolean) => void
}) {
  const [template, setTemplate] = useState<EmailTemplate | null>(null)
  const [saved, setSaved] = useState('')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState('')
  const staged = useRef(new Map<string, StagedImage>())
  const busy = useRef(false)
  const dirty = template !== null && JSON.stringify(template) !== saved
  const initialized = useRef(false)
  const load = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setStatus('Loading email…')
    try {
      const result = await loadInquiryTemplate()
      if (result.ok) {
        setTemplate(result.template)
        setSaved(JSON.stringify(result.template))
        setStatus('')
      } else setStatus(result.message)
    } catch {
      setStatus('Unable to load the email. Try again.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }, [])
  useEffect(() => {
    if (active && !initialized.current) {
      initialized.current = true
      void load()
    }
  }, [active, load])
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])
  useBlocker({
    shouldBlockFn: () =>
      pending || (dirty && !window.confirm('Discard unsaved email changes?')),
    enableBeforeUnload: dirty || pending,
    disabled: !dirty && !pending,
  })
  useEffect(() => {
    const images = staged.current
    return () => {
      for (const src of images.keys()) URL.revokeObjectURL(src)
    }
  }, [])
  useEffect(() => {
    const selected = new Set(
      [...(template?.attachments ?? []), ...(template?.inlineImages ?? [])].map(
        (image) => image.src,
      ),
    )
    for (const src of staged.current.keys())
      if (!selected.has(src)) {
        URL.revokeObjectURL(src)
        staged.current.delete(src)
      }
  }, [template])

  const update = useCallback((change: Partial<EmailTemplate>) => {
    setTemplate((current) => (current ? { ...current, ...change } : current))
    setStatus('')
  }, [])
  const updateMessage = useCallback(
    (html: string) => update({ html }),
    [update],
  )

  function addImage(file: File | null, inline: boolean) {
    if (!file || !template) return
    const src = URL.createObjectURL(file)
    staged.current.set(src, { file })
    if (inline)
      update({
        inlineImages: [...(template.inlineImages ?? []), { src, alt: '' }],
      })
    else
      update({
        attachments: [
          ...template.attachments,
          {
            src,
            name:
              Array.from(file.name)
                .map((character) =>
                  character.charCodeAt(0) < 32 ||
                  character.charCodeAt(0) === 127 ||
                  character === '/' ||
                  character === '\\'
                    ? '_'
                    : character,
                )
                .join('')
                .slice(0, 120) || 'image.png',
          },
        ],
      })
  }

  function mapImages(
    value: EmailTemplate,
    map: (src: string) => string,
  ): EmailTemplate {
    return {
      ...value,
      attachments: value.attachments.map((image) => ({
        ...image,
        src: map(image.src),
      })),
      inlineImages: value.inlineImages?.map((image) => ({
        ...image,
        src: map(image.src),
      })),
    }
  }

  let preview = ''
  if (template) {
    // Preview the body even while required fields (such as subject or image alt) are incomplete.
    preview =
      renderEmailImages(
        (template.inlineImages ?? []).map((image) => ({
          ...image,
          src:
            staged.current.has(image.src) || isMediaPath(image.src)
              ? image.src
              : '',
        })),
      ) + inquiryDetails(sample).html
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || !dirty) return
    busy.current = true
    setPending(true)
    setStatus('Saving email…')
    let validated = false
    try {
      validateEmailTemplate(
        mapImages(template, (src) =>
          staged.current.has(src) ? placeholder : src,
        ),
      )
      let total = 0
      const selected = [
        ...template.attachments,
        ...(template.inlineImages ?? []),
      ]
      for (const image of selected)
        total += staged.current.get(image.src)?.file.size ?? 0
      if (total > 10 * 1024 * 1024)
        throw new Error('Images must be 10 MB or smaller in total.')
      validated = true
      for (const image of selected) {
        const local = staged.current.get(image.src)
        if (local && !local.uploaded)
          local.uploaded = await uploadImage(local.file)
      }
      const result = await saveInquiryTemplate({
        data: mapImages(
          template,
          (src) => staged.current.get(src)?.uploaded ?? src,
        ),
      })
      if (result.ok) {
        setTemplate(result.template)
        setSaved(JSON.stringify(result.template))
        setStatus('Saved. Future inquiry confirmations will use this email.')
      } else setStatus(result.message)
    } catch (error) {
      setStatus(
        `${error instanceof InputError || (!validated && error instanceof Error) ? error.message : 'Unable to save. Please try again.'} Your edits are still here.`,
      )
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return (
    <section className="email-editor" aria-labelledby="email-editor-heading">
      <SectionDivider id="email-editor-heading">
        Inquiry confirmation email
      </SectionDivider>
      <p>
        Edit the confirmation sent to visitors. Admin login emails are
        unchanged.
      </p>
      {!template ? (
        <button type="button" disabled={pending} onClick={load}>
          {pending ? 'Loading…' : 'Edit inquiry email'}
        </button>
      ) : (
        <form
          className="inquiry-form"
          aria-describedby="email-status"
          aria-busy={pending}
          onSubmit={handleSubmit}
        >
          <fieldset className="inquiry-form" disabled={pending}>
            <legend>Email content</legend>
            <label htmlFor="email-subject">Subject</label>
            <input
              id="email-subject"
              required
              maxLength={200}
              value={template.subject}
              onChange={(event) => update({ subject: event.target.value })}
            />
            <EmailMessageEditor
              value={template.html}
              footerHtml={preview}
              disabled={pending}
              onChange={updateMessage}
            />
            <p className="content-help">
              The visitor’s submitted inquiry and the “If you did not submit”
              notice are always included automatically.
            </p>
            <fieldset className="inquiry-form">
              <legend>Images</legend>
              <p className="content-help">
                Up to five uploaded images, 5 MB each and 10 MB combined. Inline
                images appear after your message; attachments are downloadable.
                Saved uploads are publicly accessible.
              </p>
              {(template.inlineImages ?? []).map((image, index) => (
                <div className="email-image-row" key={image.src}>
                  <img
                    src={image.src}
                    alt={image.alt || 'Selected inline image preview'}
                    width={120}
                  />
                  <label htmlFor={`email-alt-${index}`}>
                    Image description
                  </label>
                  <input
                    id={`email-alt-${index}`}
                    required
                    maxLength={300}
                    value={image.alt}
                    onChange={(event) =>
                      update({
                        inlineImages: template.inlineImages!.map((item, i) =>
                          i === index
                            ? { ...item, alt: event.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="content-secondary"
                    onClick={() =>
                      update({
                        inlineImages: template.inlineImages!.filter(
                          (_, i) => i !== index,
                        ),
                      })
                    }
                  >
                    Remove inline image {index + 1}
                  </button>
                </div>
              ))}
              {template.attachments.map((image, index) => (
                <div className="email-image-row" key={`${image.src}-${index}`}>
                  <span>{image.name}</span>
                  <button
                    type="button"
                    className="content-secondary"
                    onClick={() =>
                      update({
                        attachments: template.attachments.filter(
                          (_, i) => i !== index,
                        ),
                      })
                    }
                  >
                    Remove attachment {index + 1}
                  </button>
                </div>
              ))}
              {template.attachments.length +
                (template.inlineImages?.length ?? 0) <
                5 && (
                <>
                  <ImageUpload
                    id="email-inline"
                    label="Add inline image"
                    value=""
                    onChange={(file) => addImage(file, true)}
                  />
                  <ImageUpload
                    id="email-attachment"
                    label="Attach image"
                    value=""
                    onChange={(file) => addImage(file, false)}
                  />
                </>
              )}
            </fieldset>
          </fieldset>
          <div className="content-save-bar">
            <p className="content-help">
              {dirty ? 'Unsaved changes' : 'All changes saved'}
            </p>
            <button type="submit" disabled={pending || !dirty}>
              {pending ? 'Saving…' : 'Save email changes'}
            </button>
          </div>
        </form>
      )}
      <p id="email-status" role="status">
        {status}
      </p>
    </section>
  )
}
