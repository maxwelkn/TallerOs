import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import '@fontsource-variable/instrument-sans/wght.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import '@fontsource/barlow-semi-condensed/latin-700.css'
import { App } from './app/App'
import './shared/styles.css'

const router = createBrowserRouter([{ path: '*', element: <App /> }])
const root = document.getElementById('root')
if (!root) throw new Error('TallerOS necesita un elemento raíz.')

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
