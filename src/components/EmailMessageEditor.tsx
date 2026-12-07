import { useEffect, useRef, useState } from 'react'
import { cleanEmailHtml } from '../lib/inquiry-template'

const editorDocument = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' https: blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{font:16px/1.5 Arial,sans-serif;color:#000;background:#fff;overflow-wrap:anywhere;margin:0;padding:20px}#message{min-height:160px;padding:12px;border:1px solid #aaa}#message:focus{outline:2px solid #111;outline-offset:4px}#message:empty:before{content:'Write your message here…';color:#666}img{max-width:100%;height:auto}table{max-width:100%}#automatic{margin-top:24px;border-top:1px solid #ddd;padding-top:16px}#automatic-label{font-size:12px;color:#666}</style></head><body><div id="message" role="textbox" aria-label="Email message" aria-multiline="true" tabindex="0"></div><div id="automatic-label">Automatic inquiry details and uploaded images (read-only)</div><div id="automatic"></div></body></html>`

export default function EmailMessageEditor({
  value,
  footerHtml,
  disabled,
  onChange,
}: {
  value: string
  footerHtml: string
  disabled: boolean
  onChange: (html: string) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const selection = useRef<Range | null>(null)
  const rendered = useRef<string | null>(null)
  const [ready, setReady] = useState(0)
  const [mode, setMode] = useState<'visual' | 'html'>('visual')
  const [link, setLink] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    const doc = frame.current?.contentDocument
    const message = doc?.getElementById('message')
    if (!message) return
    if (rendered.current !== value) {
      message.innerHTML = cleanEmailHtml(value)
      rendered.current = value
      selection.current = null
    }
    message.contentEditable = String(!disabled && mode === 'visual')
    message.setAttribute('aria-readonly', String(disabled || mode !== 'visual'))
  }, [value, disabled, mode, ready])

  useEffect(() => {
    const automatic =
      frame.current?.contentDocument?.getElementById('automatic')
    if (automatic) automatic.innerHTML = footerHtml
  }, [footerHtml, ready])

  useEffect(() => {
    const doc = frame.current?.contentDocument
    const message = doc?.getElementById('message')
    if (!doc || !message) return

    function captureSelection() {
      const current = doc!.getSelection()
      if (!current?.rangeCount) return
      const range = current.getRangeAt(0)
      if (
        message!.contains(range.startContainer) &&
        message!.contains(range.endContainer)
      )
        selection.current = range.cloneRange()
    }

    function changed() {
      if (disabled || mode !== 'visual') return
      const html = cleanEmailHtml(message!.innerHTML)
      if (html.length > 100000) {
        message!.innerHTML = cleanEmailHtml(rendered.current ?? '')
        selection.current = null
        setStatus('The message must be at most 100,000 HTML characters.')
        return
      }
      rendered.current = html
      onChange(html)
      captureSelection()
      setStatus('')
    }

    function paste(event: ClipboardEvent) {
      event.preventDefault()
      if (disabled || mode !== 'visual') return
      if (event.clipboardData?.files.length) {
        setStatus(
          'Use Add inline image or Attach image below to upload images.',
        )
        return
      }
      const html = event.clipboardData?.getData('text/html')
      if (html) doc!.execCommand('insertHTML', false, cleanEmailHtml(html))
      else
        doc!.execCommand(
          'insertText',
          false,
          event.clipboardData?.getData('text/plain') ?? '',
        )
      changed()
    }

    function preventDrop(event: DragEvent) {
      event.preventDefault()
    }

    function preventNavigation(event: MouseEvent) {
      const target = event.target as HTMLElement | null
      if (target?.closest('a')) event.preventDefault()
    }

    doc.addEventListener('selectionchange', captureSelection)
    message.addEventListener('input', changed)
    message.addEventListener('paste', paste)
    doc.addEventListener('drop', preventDrop)
    doc.addEventListener('dragover', preventDrop)
    doc.addEventListener('click', preventNavigation)
    return () => {
      doc.removeEventListener('selectionchange', captureSelection)
      message.removeEventListener('input', changed)
      message.removeEventListener('paste', paste)
      doc.removeEventListener('drop', preventDrop)
      doc.removeEventListener('dragover', preventDrop)
      doc.removeEventListener('click', preventNavigation)
    }
  }, [ready, disabled, mode, onChange])

  function command(name: string, argument?: string) {
    const doc = frame.current?.contentDocument
    const message = doc?.getElementById('message')
    if (!doc || !message || disabled || mode !== 'visual') return false
    message.focus()
    const range = selection.current
    const current = doc.getSelection()
    if (!current) return false
    current.removeAllRanges()
    if (
      range &&
      message.contains(range.startContainer) &&
      message.contains(range.endContainer)
    )
      current.addRange(range)
    else {
      const end = doc.createRange()
      end.selectNodeContents(message)
      end.collapse(false)
      current.addRange(end)
    }
    // Native editing commands preserve the browser's undo history and rich-text selection.
    if (!doc.execCommand(name, false, argument)) {
      setStatus(
        'This formatting action is unavailable. Select text or use Custom HTML instead.',
      )
      return false
    }
    const html = cleanEmailHtml(message.innerHTML)
    rendered.current = html
    onChange(html)
    if (current.rangeCount)
      selection.current = current.getRangeAt(0).cloneRange()
    setStatus('')
    return true
  }

  return (
    <div className="email-message-editor">
      <div
        className="email-toolbar"
        role="group"
        aria-label="Message editing mode"
      >
        <button
          type="button"
          className="content-secondary"
          disabled={disabled}
          aria-pressed={mode === 'visual'}
          onClick={() => {
            onChange(cleanEmailHtml(value))
            setMode('visual')
          }}
        >
          Visual editor
        </button>
        <button
          type="button"
          className="content-secondary"
          disabled={disabled}
          aria-pressed={mode === 'html'}
          onClick={() => setMode('html')}
        >
          Custom HTML
        </button>
      </div>
      <p id="email-message-help" className="content-help">
        {mode === 'visual'
          ? 'Click the message below to type and format it directly. Select text before using the toolbar. Your changes are saved with Save email changes.'
          : 'Edit or paste email HTML. The rendered message below stays synchronized. Scripts and unsupported markup are removed.'}
      </p>
      {mode === 'visual' ? (
        <>
          <div
            className="email-toolbar"
            role="group"
            aria-label="Text formatting"
          >
            {(
              [
                ['Bold', 'bold'],
                ['Italic', 'italic'],
                ['Underline', 'underline'],
                ['Heading', 'formatBlock', 'h2'],
                ['Paragraph', 'formatBlock', 'p'],
                ['Bullet list', 'insertUnorderedList'],
                ['Numbered list', 'insertOrderedList'],
                ['Undo', 'undo'],
                ['Redo', 'redo'],
              ] as const
            ).map(([label, action, argument]) => (
              <button
                key={label}
                type="button"
                className="content-secondary"
                disabled={disabled || !ready}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => command(action, argument)}
              >
                {label}
              </button>
            ))}
          </div>
          <label htmlFor="email-link">Link URL</label>
          <div className="email-link-row">
            <input
              id="email-link"
              type="text"
              inputMode="url"
              placeholder="https://example.com"
              value={link}
              disabled={disabled}
              onChange={(event) => setLink(event.target.value)}
            />
            <button
              type="button"
              className="content-secondary"
              disabled={disabled || !ready}
              onClick={() => {
                try {
                  const url = new URL(link)
                  if (url.protocol !== 'https:' || url.username || url.password)
                    throw new Error()
                  if (command('createLink', url.href))
                    setStatus('Link inserted. Save email changes to keep it.')
                } catch {
                  setStatus('Enter an HTTPS link without credentials.')
                }
              }}
            >
              Insert link
            </button>
          </div>
        </>
      ) : (
        <>
          <label htmlFor="email-html">Message HTML</label>
          <textarea
            id="email-html"
            rows={12}
            maxLength={100000}
            disabled={disabled}
            value={value}
            aria-describedby="email-message-help"
            onChange={(event) => onChange(event.target.value)}
          />
        </>
      )}
      <iframe
        ref={frame}
        title="Editable inquiry email"
        className="email-preview"
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        aria-describedby="email-message-help"
        srcDoc={editorDocument}
        onLoad={() => {
          rendered.current = null
          selection.current = null
          setReady((count) => count + 1)
        }}
      />
      <p className="content-help" role="status">
        {status}
      </p>
    </div>
  )
}
