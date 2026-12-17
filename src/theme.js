import { useState, useEffect, useCallback } from 'react'

// One breakpoint for "this is a phone/narrow view" - shared by App.jsx (both the
// touch-device check and the resize-driven narrow state) and index.css.
export const PHONE_MAX = 760
// Width of the docked Format side panel.
export const PANEL_W = 300

// Three resolved palettes: white (clean, the default), light (the cork board)
// and dark (black). Kept as plain JS objects (not only CSS vars) because the
// canvas layer - background, edge stroke, minimap - needs real color values in
// JS, not var(--x). The CSS-var mirror in index.css themes the
// chrome (panels, buttons); this object themes the canvas.
export const THEMES = {
  dark: {
    canvas: '#0b0b0c',
    accent: '#ff4438', accentSoft: 'rgba(255,68,56,0.16)',
    text: '#f1f2f4', muted: '#a8adb6',
    panel: '#232327', panelBorder: '#3a3a41',
    nodeBg: '#17171a', nodeBorder: '#2c2c30',
    minimapBg: 'rgba(18,18,20,0.85)', minimapNode: '#55575c',
  },
  white: {
    canvas: '#ffffff',
    accent: '#d92b1f', accentSoft: 'rgba(217,43,31,0.1)',
    text: '#111827', muted: '#6b7280',
    panel: '#ffffff', panelBorder: '#e8eaed',
    nodeBg: '#ffffff', nodeBorder: '#e2e4e8',
    minimapBg: 'rgba(255,255,255,0.9)', minimapNode: '#b8bcc4',
  },
  light: {
    canvas: '#e0cfa6',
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
    if (typeof window === 'undefined') return 'white'
    const saved = localStorage.getItem(KEY)
    return saved in THEMES ? saved : 'white' // white by default; cork and dark are a pick away
  })
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem(KEY, theme)
  }, [theme])
  // The gallery's sun/moon flips white <-> dark; the cork board is picked in Format.
  const toggle = useCallback(() => setTheme(t => (t === 'dark' ? 'white' : 'dark')), [])
  const pick = useCallback((name) => { if (name in THEMES) setTheme(name) }, [])
  return { theme, toggle, pick, t: THEMES[theme] }
}
