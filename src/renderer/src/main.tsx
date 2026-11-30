import './styles/app.css'
import './styles/dialog.css'
import './styles/palette.css'
import './styles/orders.css'
import './styles/teams.css'
import './styles/signalbox.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

// a file or link dropped anywhere must not navigate the window away from the app
for (const type of ['dragover', 'drop'] as const)
  window.addEventListener(type, (e) => e.preventDefault())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
