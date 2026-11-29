import './styles/base.css'
import './styles/flap.css'
import './styles/drawing.css'
import './styles/desk.css'
import './styles/screens.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
