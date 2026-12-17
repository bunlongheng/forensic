// Shared by the Format panel pieces: the Mindmaps blue active state and chip button.
export const BLUE = 'var(--pick)' // Mindmaps blue, brighter in dark (index.css)

export function chip(active) {
  return {
    padding: '5px 10px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit',
    border: `1px solid ${active ? BLUE : 'var(--border)'}`,
    background: active ? 'var(--pick-bg)' : 'var(--panel)',
    fontSize: 11.5, fontWeight: active ? 600 : 500, color: active ? BLUE : 'var(--text)',
  }
}
