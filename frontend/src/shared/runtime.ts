export const gmailMode = import.meta.env.VITE_TALLEROS_GMAIL === 'true'
export const runtimeLabel = gmailMode ? 'Instancia Gmail' : 'Entorno de pruebas'
