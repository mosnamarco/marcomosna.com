import { useRef, useState } from 'react'
import { IMAGE_ACCEPT, MAX_IMAGE_BYTES } from '../lib/media'

export default function ImageUpload({
  id,
  label,
  value,
  hint,
  onChange,
}: {
  id: string
  label: string
  value: string
  hint?: string
  onChange: (file: File | null) => void
}) {
  const [error, setError] = useState('')
  const [focused, setFocused] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  function selectFile(file: File) {
    if (
      !IMAGE_ACCEPT.split(',').includes(file.type) ||
      file.size > MAX_IMAGE_BYTES ||
      file.size === 0
    ) {
      setError('Choose a PNG, JPEG, WebP or GIF image, up to 5 MB.')
      return
    }
    setError('')
    onChange(file)
  }
  return (
    <div className="image-upload" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className="image-upload-label">
        {label}
      </span>
      <input
        ref={picker}
        id={id}
        type="file"
        hidden
        accept={IMAGE_ACCEPT}
        aria-label={label}
        onChange={(event) => {
          const input = event.currentTarget
          const file = input.files?.[0]
          if (!file) return
          input.value = ''
          selectFile(file)
        }}
      />
      <button
        type="button"
        className="image-paste-area"
        aria-describedby={`${id}-help ${id}-status`}
        onClick={(event) => event.currentTarget.focus()}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPaste={(event) => {
          if (event.currentTarget.matches(':disabled')) return
          const file = Array.from(event.clipboardData.files).find((item) =>
            item.type.startsWith('image/'),
          )
          if (!file) return
          event.preventDefault()
          selectFile(file)
        }}
      >
        {focused
          ? 'Ready to paste — ⌘V / Ctrl+V your image here'
          : 'Click here to paste an image'}
      </button>
      <div className="image-upload-actions">
        <button
          type="button"
          className="content-secondary"
          onClick={() => picker.current?.click()}
        >
          Choose image
        </button>
        {value && (
          <button
            type="button"
            className="content-secondary"
            onClick={() => {
              onChange(null)
              setError('')
            }}
          >
            Remove image
          </button>
        )}
      </div>
      <div className="image-upload-help" id={`${id}-help`}>
        <p className="content-help">
          PNG, JPEG, WebP or GIF · Up to 5 MB.{hint ? ` ${hint}` : ''}
        </p>
        <p className="content-help">
          Images stay local until Save changes, then become publicly accessible.
        </p>
      </div>
      <p
        id={`${id}-status`}
        className="content-help image-upload-status"
        role="status"
      >
        {error ||
          (value.startsWith('blob:')
            ? 'Image selected — not saved yet.'
            : value
              ? 'Current image is saved.'
              : 'No image selected.')}
      </p>
    </div>
  )
}
