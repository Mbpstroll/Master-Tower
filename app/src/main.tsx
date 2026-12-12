import { createRoot } from 'react-dom/client'
import './styles/base.css'
import './styles/panels.css'
import './styles/labels.css'
import './styles/lobby.css'
import './styles/chat.css'
import './styles/sheet.css'
import './styles/dice.css'
import './styles/music.css'
import './styles/combat.css'
import './styles/responsive.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<App />)
