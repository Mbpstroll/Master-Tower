import { createRoot } from 'react-dom/client'
import './styles/base.css'
import './styles/panels.css'
import './styles/labels.css'
import './styles/lobby.css'
import './features/chat/chat.css'
import './styles/sheet.css'
import './features/dice/dice.css'
import './features/music/music.css'
import './features/combat/combat.css'
import './styles/responsive.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<App />)
