import { useState } from 'react'
import { Icon } from './Icon.jsx'
import { BLUE } from '../lib/panelStyle.js'

// Side panel building blocks, cloned from the Mindmaps side panel so both apps
// read the same: collapsible uppercase sections split by hairlines, chip and
// tile buttons with a blue active state, and dark pill switches.

export function HR() {
  return <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
}

export function SBlock({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ padding: '8px 12px 8px', borderBottom: '1px solid var(--border)' }}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} style={{
        display: 'flex', alignItems: 'center', gap: 5, marginBottom: open ? 7 : 0, width: '100%',
        background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
      }}>
        <span style={{
          fontSize: 9, color: 'var(--muted)', display: 'inline-block',
          transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 120ms ease',
        }}>▼</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)', letterSpacing: '.04em', textTransform: 'uppercase' }}>{title}</span>
      </button>
      {open && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{children}</div>}
    </div>
  )
}

// Icon over a label, in a 2-up grid - the Mindmaps "Type" picker.
export function Tile({ icon, label, onClick, active, title }) {
  return (
    <button onClick={onClick} title={title || label} aria-pressed={active == null ? undefined : Boolean(active)} style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, padding: '10px 4px 8px', borderRadius: 8,
      border: `1.5px solid ${active ? BLUE : 'var(--border)'}`, background: active ? 'var(--pick-bg)' : 'var(--panel)',
      color: active ? BLUE : 'var(--text)', cursor: 'pointer', fontFamily: 'inherit', minWidth: 0,
    }}>
      <Icon name={icon} size={20} />
      <span style={{ fontSize: 11, fontWeight: active ? 700 : 500, color: active ? BLUE : 'var(--text)' }}>{label}</span>
    </button>
  )
}

export function Tiles({ children }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>{children}</div>
}

// Label left, dark pill switch right.
export function SwitchRow({ label, value, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ fontSize: 12.5, color: 'var(--text)' }}>{label}</span>
      <button role="switch" aria-checked={Boolean(value)} aria-label={label} title={value ? 'On' : 'Off'} onClick={() => onChange(!value)} style={{
        width: 40, height: 22, borderRadius: 11, border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0,
        background: value ? 'var(--text)' : 'var(--border)', position: 'relative', transition: 'background .2s',
      }}>
        <span style={{
          position: 'absolute', top: 3, left: value ? 21 : 3, width: 16, height: 16, borderRadius: '50%',
          background: value ? 'var(--panel)' : '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.3)', transition: 'left .2s', display: 'block',
        }} />
      </button>
    </div>
  )
}

// One full-width action, like Mindmaps' "Auto Icons" button.
export function WideBtn({ icon, label, onClick, title, danger }) {
  return (
    <button onClick={onClick} title={title || label} style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', boxSizing: 'border-box', padding: '9px 12px',
      borderRadius: 8, border: `1px solid ${danger ? 'rgba(216,58,46,.45)' : 'var(--border)'}`, background: 'var(--panel)', color: danger ? '#d83a2e' : 'var(--text)',
      cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 500, textAlign: 'left',
    }}>{icon && <Icon name={icon} size={15} />}{label}</button>
  )
}
