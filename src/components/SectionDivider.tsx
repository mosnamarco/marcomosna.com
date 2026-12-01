type SectionDividerProps = {
  id: string
  children: React.ReactNode
}

export default function SectionDivider({ id, children }: SectionDividerProps) {
  return (
    <div className="section-divider">
      <hr />
      <h2 id={id}>{children}</h2>
    </div>
  )
}
