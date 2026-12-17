import { useState, useEffect, useCallback } from 'react'

// One breakpoint for "this is a phone/narrow view" - shared by App.jsx (both the
// touch-device check and the resize-driven narrow state) and index.css.
export const PHONE_MAX = 760
// Width of the docked Format side panel.
export const PANEL_W = 300

// Three resolved palettes: white (clean), light (the cork board) and dark (black). Kept as plain JS objects (not only CSS vars) because the
// canvas layer - React Flow's Background dots, edge stroke, minimap - needs real
// color values in JS, not var(--x). The CSS-var mirror in index.css themes the
// chrome (panels, buttons); this object themes the canvas.
export const THEMES = {
  dark: {
    canvas: '#0b0b0c', dot: '#2a2b2e', grid: '#18191b',
    accent: '#ff4438', accentSoft: 'rgba(255,68,56,0.16)',
    text: '#f1f2f4', muted: '#a8adb6',
    panel: '#232327', panelBorder: '#3a3a41',
    nodeBg: '#17171a', nodeBorder: '#2c2c30',
    minimapBg: 'rgba(18,18,20,0.85)', minimapNode: '#55575c',
  },
  white: {
    canvas: '#ffffff', dot: '#dfe2e6', grid: '#eef0f2',
    accent: '#d92b1f', accentSoft: 'rgba(217,43,31,0.1)',
    text: '#111827', muted: '#6b7280',
    panel: '#ffffff', panelBorder: '#e8eaed',
    nodeBg: '#ffffff', nodeBorder: '#e2e4e8',
    minimapBg: 'rgba(255,255,255,0.9)', minimapNode: '#b8bcc4',
  },
  light: {
    canvas: '#e0cfa6', dot: '#cbb684', grid: '#d6c194',
    accent: '#d92b1f', accentSoft: 'rgba(217,43,31,0.12)',
    text: '#1a1d21', muted: '#5f646c',
    panel: '#ffffff', panelBorder: '#e6e1d5',
    nodeBg: '#ffffff', nodeBorder: '#e2ddce',
    minimapBg: 'rgba(255,252,245,0.85)', minimapNode: '#8a6a3f',
  },
}

const KEY = 'forensic-theme'

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light'
    const saved = localStorage.getItem(KEY)
    return saved in THEMES ? saved : 'light' // the cork board by default
  })
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem(KEY, theme)
  }, [theme])
  const toggle = useCallback(() => setTheme(t => (t === 'dark' ? 'light' : 'dark')), [])
  const pick = useCallback((name) => { if (name in THEMES) setTheme(name) }, [])
  return { theme, toggle, pick, t: THEMES[theme] }
}
