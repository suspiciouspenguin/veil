import { createRoot } from 'react-dom/client'
import App from './App'
import { Reply } from './Ask'
import './style.css'
import './group.css'

createRoot(document.getElementById('root')!).render(
  location.hash.startsWith('#answer=') ? <Reply /> : <App />
)
if (!location.hash.startsWith('#answer=') && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('./sw.js').catch(() => {
      console.warn('Offline assets unavailable. Veil will continue to work in this tab.')
    })
  )
}
