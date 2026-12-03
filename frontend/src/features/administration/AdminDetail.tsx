import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { PanelRightClose, PanelRightOpen } from 'lucide-react'

export function AdminDetail({ detail, children }: { detail?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  const controls = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const hasDetail = Boolean(detail)

  useEffect(() => {
    if (hasDetail) controls.current?.focus()
  }, [hasDetail, open])

  return (
    <div className={`management-grid directory admin-directory ${hasDetail && open ? 'admin-directory-expanded' : ''}`}>
      <div className="admin-directory-list">
        {hasDetail && !open && <button ref={controls} type="button" className="button ghost" aria-controls={panelId} aria-expanded={false} onClick={() => setOpen(true)}><PanelRightOpen size={17} aria-hidden /> Mostrar detalle</button>}
        {children}
      </div>
      {hasDetail && <section id={panelId} className="admin-detail" hidden={!open} aria-label="Detalle seleccionado">
        <button ref={open ? controls : undefined} type="button" className="button ghost" aria-controls={panelId} aria-expanded={open} onClick={() => setOpen(false)}><PanelRightClose size={17} aria-hidden /> Ocultar detalle</button>
        {detail}
      </section>}
    </div>
  )
}
