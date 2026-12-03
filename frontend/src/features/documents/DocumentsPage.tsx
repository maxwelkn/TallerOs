import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, FileText, RefreshCw, Search, Trash2, Upload } from 'lucide-react'
import { ApiError, errorMessage, type Account, type Api } from '../../shared/api'

type WorkshopDocument = { id: string; name: string; contentType: string; size: number; uploadedUtc: string; uploadedBy: string }
type DocumentsState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; items: WorkshopDocument[] }
const maximumSize = 10 * 1024 * 1024
const formatDate = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })
const formatNumber = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 1 })

function fileSize(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${formatNumber.format(size / 1024)} KiB`
  return `${formatNumber.format(size / (1024 * 1024))} MiB`
}

function uncertain(error: unknown) {
  return !(error instanceof ApiError) || error.status >= 500
}

export function DocumentsPage({ account, api }: { account: Account; api: Api }) {
  const [state, setState] = useState<DocumentsState>({ kind: 'loading' })
  const [loadVersion, setLoadVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [file, setFile] = useState<File>()
  const [selected, setSelected] = useState<WorkshopDocument>()
  const [busy, setBusy] = useState<'upload' | 'delete' | 'download'>()
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string }>()
  const fileField = useRef<HTMLInputElement>(null)
  const downloads = useRef<AbortController | undefined>(undefined)

  useEffect(() => () => { downloads.current?.abort() }, [])

  useEffect(() => {
    const controller = new AbortController()
    api<WorkshopDocument[]>('/documents', { signal: controller.signal }).then((items) => {
      if (!controller.signal.aborted) setState({ kind: 'ready', items })
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setState({ kind: 'error', message: errorMessage(failure) })
    })
    return () => controller.abort()
  }, [api, loadVersion])

  function refresh() {
    setState({ kind: 'loading' })
    setLoadVersion((current) => current + 1)
  }

  function clearFile() {
    setFile(undefined)
    if (fileField.current) fileField.current.value = ''
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy || state.kind !== 'ready') return
    setFeedback(undefined)
    if (file.size === 0 || file.size > maximumSize) {
      setFeedback({ kind: 'error', text: file.size === 0 ? 'Selecciona un archivo que tenga contenido.' : 'El archivo supera el límite de 10 MiB.' })
      return
    }

    const body = new FormData()
    body.append('file', file)
    setBusy('upload')
    try {
      const item = await api<WorkshopDocument>('/documents', { method: 'POST', body })
      setFeedback({ kind: 'success', text: `Se subió «${item.name}».` })
      setSearch('')
      clearFile()
      refresh()
    } catch (failure) {
      const checkFirst = uncertain(failure)
      setFeedback({ kind: 'error', text: checkFirst ? 'No pudimos confirmar la subida. Revisa la lista actualizada antes de volver a adjuntar el archivo.' : errorMessage(failure) })
      if (checkFirst) {
        clearFile()
        refresh()
      }
    } finally {
      setBusy(undefined)
    }
  }

  async function download(item: WorkshopDocument) {
    if (busy) return
    const controller = new AbortController()
    downloads.current = controller
    setFeedback(undefined)
    setBusy('download')
    try {
      const fileContents = await api.download(`/documents/${encodeURIComponent(item.id)}/download`, controller.signal)
      const url = URL.createObjectURL(fileContents)
      const link = document.createElement('a')
      link.href = url
      link.download = item.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (failure) {
      if (!controller.signal.aborted) setFeedback({ kind: 'error', text: errorMessage(failure) })
    } finally {
      downloads.current = undefined
      if (!controller.signal.aborted) setBusy(undefined)
    }
  }

  async function remove() {
    if (!selected || busy) return
    setBusy('delete')
    setFeedback(undefined)
    try {
      await api(`/documents/${encodeURIComponent(selected.id)}`, { method: 'DELETE' })
      setFeedback({ kind: 'success', text: `Se eliminó «${selected.name}».` })
      setSelected(undefined)
      refresh()
    } catch (failure) {
      setFeedback({ kind: 'error', text: errorMessage(failure) })
      setSelected(undefined)
      refresh()
    } finally {
      setBusy(undefined)
    }
  }

  const isAdmin = account.role === 'Administrator'
  const items = state.kind === 'ready' ? state.items : []
  const term = search.trim().toLocaleLowerCase('es-DO')
  const visible = items.filter((item) => item.name.toLocaleLowerCase('es-DO').includes(term))

  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading">
        <div><h1>Documentos</h1><p>{isAdmin ? 'Reúne los archivos del taller en un solo lugar. Sube, busca y descarga los documentos registrados por sus cuentas.' : 'Guarda archivos de tu trabajo en el taller para encontrarlos y descargarlos cuando los necesites. Aquí ves los documentos que subiste con tu cuenta.'}</p></div>
        <button className="button ghost" type="button" disabled={Boolean(busy) || state.kind === 'loading'} onClick={refresh}><RefreshCw size={17} aria-hidden /> Actualizar</button>
      </header>
      {feedback && <p className={`notice notice-${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
      <div className="management-grid directory">
        <section className="management-card">
          <h2>Archivos disponibles</h2>
          <label className="search-field management-search"><Search size={19} aria-hidden /><input type="search" aria-label="Buscar documento" placeholder="Nombre del archivo" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          {state.kind === 'loading' && <p role="status">Cargando documentos…</p>}
          {state.kind === 'error' && <p className="notice notice-error" role="alert">{state.message}</p>}
          {state.kind === 'ready' && (visible.length ? (
            <ul className="management-list">
              {visible.map((item) => <li key={item.id} className="document-row">
                <div className="document-info">
                  <span className="empty-icon"><FileText size={21} aria-hidden /></span>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{fileSize(item.size)} · <time dateTime={item.uploadedUtc}>{formatDate.format(new Date(item.uploadedUtc))}</time></span>
                    {isAdmin && <span>{item.uploadedBy === account.id ? 'Subido por ti' : `Cuenta ${item.uploadedBy.slice(0, 8)}`}</span>}
                  </div>
                </div>
                <div className="action-row document-actions">
                  <button type="button" className="button ghost" aria-label={`Descargar ${item.name}`} disabled={Boolean(busy)} onClick={() => download(item)}><Download size={17} aria-hidden /> Descargar</button>
                  <button type="button" className="icon-button document-remove" aria-label={`Eliminar ${item.name}`} title="Eliminar documento" disabled={Boolean(busy)} onClick={() => setSelected(item)}><Trash2 size={18} aria-hidden /></button>
                </div>
                {selected?.id === item.id && <div className="management-confirm document-confirm" role="group" aria-label={`Eliminar ${item.name}`}>
                  <h3>¿Eliminar «{item.name}»?</h3>
                  <p>El documento dejará de estar disponible en TallerOS.</p>
                  <div className="action-row">
                    <button className="button danger" type="button" disabled={Boolean(busy)} onClick={remove}>{busy === 'delete' ? 'Eliminando…' : 'Confirmar eliminación'}</button>
                    <button className="button ghost" type="button" disabled={Boolean(busy)} onClick={() => setSelected(undefined)}>Cancelar</button>
                  </div>
                </div>}
              </li>)}
            </ul>
          ) : <p className="management-empty">{items.length ? 'No hay archivos con ese nombre.' : 'Todavía no hay documentos disponibles.'}</p>)}
        </section>
        <section className="management-card">
          <h2 className="management-title"><Upload size={23} aria-hidden /> Subir documento</h2>
          <p id="upload-hint">Selecciona un archivo de hasta 10 MiB.</p>
          <form className="form-stack" onSubmit={upload} aria-busy={busy === 'upload'}>
            <div className="field-label">
              <label htmlFor="document-file">Archivo</label>
              <div className="file-picker">
                <input id="document-file" ref={fileField} type="file" aria-describedby="upload-hint selected-file" disabled={Boolean(busy)} onChange={(event) => {
                  setFeedback(undefined)
                  setFile(event.target.files?.[0])
                }} />
                <span className="file-picker-action" aria-hidden="true">Elegir archivo</span>
                <span id="selected-file" aria-live="polite">{file ? `${file.name} · ${fileSize(file.size)}` : 'Ningún archivo seleccionado'}</span>
              </div>
            </div>
            <button className="button primary" type="submit" disabled={!file || Boolean(busy) || state.kind !== 'ready'}><Upload size={17} aria-hidden />{busy === 'upload' ? 'Subiendo…' : 'Subir archivo'}</button>
          </form>
        </section>
      </div>
    </main>
  )
}
