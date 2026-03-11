import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'library-theme';
const CUSTOM_THEME_KEY = 'library-ai-theme';
const CUSTOM_STYLE_ID = 'library-custom-theme';

const THEME_KEYS = [
  ['bg', '--bg'],
  ['bgElevated', '--bg-elevated'],
  ['bgInput', '--bg-input'],
  ['bgMuted', '--bg-muted'],
  ['border', '--border'],
  ['text', '--text'],
  ['textMuted', '--text-muted'],
  ['textDim', '--text-dim'],
  ['textSubtle', '--text-subtle'],
  ['link', '--link'],
  ['accent', '--accent'],
  ['accentHover', '--accent-hover'],
  ['accentText', '--accent-text'],
  ['headerBorder', '--header-border'],
];

function themePayloadToCss(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const vars = THEME_KEYS.map(([key, cssVar]) => {
    const value = payload[key];
    return value && /^#[0-9a-fA-F]{6}$/.test(value) ? `${cssVar}: ${value};` : null;
  }).filter(Boolean);
  return `:root { ${vars.join(' ')} }`;
}

function applyCustomThemeToDom(payload) {
  let el = document.getElementById(CUSTOM_STYLE_ID);
  if (!el) {
    el = document.createElement('style');
    el.id = CUSTOM_STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = payload ? themePayloadToCss(payload) : '';
}

function removeCustomThemeFromDom() {
  const el = document.getElementById(CUSTOM_STYLE_ID);
  if (el) el.remove();
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'dark';
    } catch {
      return 'dark';
    }
  });

  const [customTheme, setCustomThemeState] = useState(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_THEME_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  });

  const applyTheme = useCallback((nextTheme, customPayload) => {
    document.documentElement.setAttribute('data-theme', nextTheme);
    if (nextTheme === 'custom' && customPayload) {
      applyCustomThemeToDom(customPayload);
    } else {
      removeCustomThemeFromDom();
    }
  }, []);

  useEffect(() => {
    applyTheme(theme, theme === 'custom' ? customTheme : null);
  }, [theme, customTheme, applyTheme]);

  const setTheme = useCallback((value) => {
    const next = value === 'light' ? 'light' : value === 'custom' ? 'custom' : 'dark';
    setThemeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {
      console.warn('Could not save theme to localStorage', e);
    }
  }, []);

  const setCustomThemeAndApply = useCallback((payload) => {
    if (!payload || typeof payload !== 'object') return;
    setCustomThemeState(payload);
    try {
      localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('Could not save custom theme to localStorage', e);
    }
    setThemeState('custom');
    try {
      localStorage.setItem(STORAGE_KEY, 'custom');
    } catch (_) {}
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, customTheme, setCustomThemeAndApply }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
