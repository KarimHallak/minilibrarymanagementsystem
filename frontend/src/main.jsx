import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import App from './App';
import './index.css';

// Apply saved theme immediately to avoid flash on load
(function applySavedTheme() {
  try {
    const saved = localStorage.getItem('library-theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    } else if (saved === 'custom') {
      const raw = localStorage.getItem('library-ai-theme');
      if (raw) {
        try {
          const payload = JSON.parse(raw);
          if (payload && typeof payload === 'object') {
            document.documentElement.setAttribute('data-theme', 'custom');
            const vars = [
              ['bg', '--bg'], ['bgElevated', '--bg-elevated'], ['bgInput', '--bg-input'], ['bgMuted', '--bg-muted'],
              ['border', '--border'], ['text', '--text'], ['textMuted', '--text-muted'], ['textDim', '--text-dim'],
              ['textSubtle', '--text-subtle'], ['link', '--link'], ['accent', '--accent'], ['accentHover', '--accent-hover'],
              ['accentText', '--accent-text'], ['headerBorder', '--header-border'],
            ].map(([k, v]) => payload[k] && /^#[0-9a-fA-F]{6}$/.test(payload[k]) ? `${v}: ${payload[k]};` : '').filter(Boolean);
            const style = document.createElement('style');
            style.id = 'library-custom-theme';
            style.textContent = `:root { ${vars.join(' ')} }`;
            document.head.appendChild(style);
          }
        } catch (_) {}
      }
    }
  } catch (_) {}
})();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
