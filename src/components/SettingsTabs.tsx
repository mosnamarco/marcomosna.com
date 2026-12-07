export default function SettingsTabs<T extends string>({
  id,
  label,
  items,
  value,
  onChange,
}: {
  id: string
  label: string
  items: readonly { id: T; label: string; dirty?: boolean }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="settings-tabs" role="tablist" aria-label={label}>
      {items.map((item, index) => (
        <button
          key={item.id}
          id={`${id}-tab-${item.id}`}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          aria-controls={`${id}-panel-${item.id}`}
          tabIndex={value === item.id ? 0 : -1}
          onClick={() => onChange(item.id)}
          onKeyDown={(event) => {
            const next =
              event.key === 'ArrowRight'
                ? (index + 1) % items.length
                : event.key === 'ArrowLeft'
                  ? (index + items.length - 1) % items.length
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? items.length - 1
                      : null
            if (next === null) return
            event.preventDefault()
            event.currentTarget.parentElement
              ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
              [next]?.focus()
          }}
        >
          {item.label}
          {item.dirty && (
            <>
              <span className="settings-dirty-dot" aria-hidden="true" />
              <span className="sr-only"> — unsaved changes</span>
            </>
          )}
        </button>
      ))}
    </div>
  )
}
