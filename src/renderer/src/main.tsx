import './styles/app.css'
import './styles/dialog.css'
import './styles/palette.css'
import './styles/orders.css'
import './styles/teams.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
