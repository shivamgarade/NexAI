import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles/main.scss';

// Handle dynamic module import failures when a new deployment invalidates cached chunk hashes
window.addEventListener('vite:preloadError', (event) => {
  console.warn('Vite preload error detected; reloading to fetch updated chunks...', event);
  const reloadKey = 'nexai_chunk_reload';
  const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
  // Avoid infinite reload loops if network is down
  if (Date.now() - lastReload > 10000) {
    sessionStorage.setItem(reloadKey, String(Date.now()));
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
