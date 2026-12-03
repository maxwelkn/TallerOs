import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, CarFront, ChartNoAxesColumn, ClipboardList, Files, LogOut, Menu, ShieldCheck, UserRound, X } from 'lucide-react'
import { Link } from 'react-router'
import { roleLabels } from '../features/access/AccountPage'
import { Brand } from '../features/access/AccessPages'
import type { Account } from '../shared/api'
import { runtimeLabel } from '../shared/runtime'

const menu = [
  { to: '/taller', label: 'Mesa de trabajo', icon: ClipboardList },
  { to: '/recepcion', label: 'Recepción', icon: CarFront },
  { to: '/documentos', label: 'Documentos', icon: Files },
  { to: '/reportes', label: 'Reportes', icon: ChartNoAxesColumn },
  { to: '/avisos', label: 'Notificaciones', icon: Bell },
]

export function AppShell({ account, path, inWorkshop, loggingOut, onSignOut, children }: {
  account: Account; path: string; inWorkshop: boolean; loggingOut: boolean; onSignOut: () => void; children: ReactNode
}) {
  const [expanded, setExpanded] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const mobileTrigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    dialog.current?.close()
  }, [path])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 761px)')
    function onResize(event: MediaQueryListEvent) {
      if (event.matches) dialog.current?.close()
    }
    desktop.addEventListener('change', onResize)
    return () => desktop.removeEventListener('change', onResize)
  }, [])

  function openMenu() {
    dialog.current?.showModal()
    setMobileOpen(true)
  }

  function navigation() {
    return (
      <nav className="app-nav" aria-label="Navegación principal">
        {menu.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} aria-current={(to === '/taller' ? inWorkshop : path === to) ? 'page' : undefined} onClick={() => dialog.current?.close()}>
            <Icon size={19} aria-hidden />{label}
          </Link>
        ))}
        {account.role === 'Administrator' && (
          <Link to="/administracion/usuarios" aria-current={path.startsWith('/administracion') ? 'page' : undefined} onClick={() => dialog.current?.close()}>
            <ShieldCheck size={19} aria-hidden />Administración
          </Link>
        )}
      </nav>
    )
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Ir al contenido</a>
      <aside id="desktop-navigation" className="sidebar" hidden={!expanded}>
        <Link className="brand" to="/taller" aria-label="TallerOS, mesa de trabajo"><Brand /></Link>
        {navigation()}
      </aside>
      <div className="app-main">
        <header className="app-header">
          <button className="button ghost desktop-menu-trigger" type="button" aria-expanded={expanded} aria-controls="desktop-navigation" onClick={() => setExpanded((state) => !state)}><Menu size={19} aria-hidden /> Menú</button>
          <button ref={mobileTrigger} className="button ghost mobile-menu-trigger" type="button" aria-expanded={mobileOpen} aria-controls="mobile-navigation" onClick={openMenu}><Menu size={19} aria-hidden /> Menú</button>
          <span className="runtime-label shell-runtime">{runtimeLabel}</span>
          <div className="account">
            <div className="account-name"><strong>{account.name}</strong><span>{roleLabels[account.role]}</span></div>
            <Link to="/cuenta" className="account-link" aria-label="Mi cuenta" aria-current={path.startsWith('/cuenta') ? 'page' : undefined}><UserRound size={19} aria-hidden /></Link>
            <button className="icon-button sign-out" type="button" onClick={onSignOut} disabled={loggingOut} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={19} aria-hidden /></button>
          </div>
        </header>
        {children}
      </div>
      <dialog id="mobile-navigation" ref={dialog} className="mobile-menu" aria-label="Menú" onClose={() => {
        setMobileOpen(false)
        mobileTrigger.current?.focus()
      }}>
        <div className="mobile-menu-heading">
          <Link className="brand" to="/taller" aria-label="TallerOS, mesa de trabajo" onClick={() => dialog.current?.close()}><Brand /></Link>
          <button type="button" className="icon-button mobile-menu-close" aria-label="Cerrar menú" onClick={() => dialog.current?.close()}><X size={20} aria-hidden /></button>
        </div>
        {navigation()}
      </dialog>
    </div>
  )
}
