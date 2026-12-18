import { useStore } from '@xyflow/react'
import { Icon } from './Icon.jsx'
import { PANEL_W } from '../theme.js'
import { PasscodeSection } from './PasscodeControl.jsx'
import { SBlock, Tile, Tiles, WideBtn } from './panelKit.jsx'
import { BLUE } from '../lib/panelStyle.js'

const SAVE_LABEL = {
  saving: 'Saving…', saved: 'Saved', error: 'Offline · safe on this device', idle: '',
  toolarge: 'Too large to sync - shrink or remove images', unauth: 'Signed out - sign in again to save',
  failed: 'Save failed - will retry on the next change',
}
const SAVE_ERROR_STATES = new Set(['error', 'toolarge', 'unauth', 'failed'])

const iconBtn = {
  display: 'grid', placeItems: 'center', width: 27, height: 27, borderRadius: 7,
  background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text)',
}

const pillBtn = {
  display: 'flex', alignItems: 'center', gap: 5, padding: '6px 11px', borderRadius: 999,
  background: 'var(--panel-2)', border: '1px solid var(--border)', color: 'var(--text)',
  cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
}

// Live zoom %, read straight from the React Flow store. Kept as its own component
// on purpose: the viewport changes on EVERY frame of a pan/zoom, and holding that
// number in Board state re-rendered the whole board (canvas, toolbar, inspector,
// add-menu) 60x a second. Only this <span> re-renders now.
const selectZoomPct = (s) => Math.round(s.transform[2] * 100)

function ZoomPct() {
  const pct = useStore(selectZoomPct)
  return <span className="mono fx-mobile-hide" style={{ fontSize: 10.5, color: 'var(--muted)', padding: '0 5px', minWidth: 40, textAlign: 'center' }}>{pct}%</span>
}

// The floating chrome over the canvas: title + save pill on the left, the tool
// cluster and the Format pill on the right. It slides left of the docked panel.
export function BoardTopBar({
  canEdit, readOnly, title, onTitle, save, adding, onBack,
  undo, redo, canUndo, canRedo, onFit, quickTools = [], onQuickTool, onFormat, formatOpen,
}) {
  const saveLabel = SAVE_LABEL[save]
  const dim = (on) => ({ ...iconBtn, opacity: on ? 1 : 0.35, cursor: on ? 'pointer' : 'default' })
  return (
    <div className="fx-noexport fx-topbar" style={{ position: 'absolute', top: 42, left: 42, right: formatOpen ? PANEL_W + 14 : 42, zIndex: 'var(--z-chrome)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, pointerEvents: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: '4px 8px', boxShadow: 'var(--shadow-sm)', pointerEvents: 'auto' }}>
        <button onClick={onBack} title="Back to boards" style={iconBtn}><Icon name="back" size={16} /></button>
        {canEdit ? (
          <input
            value={title}
            onChange={(e) => onTitle(e.target.value)}
            aria-label="Board title"
            maxLength={200}
            className="mono fx-mobile-hide"
            style={{
              background: 'transparent', border: 'none', outline: 'none', fontSize: 13, fontWeight: 700, color: 'var(--text)',
              flex: `0 1 ${Math.min(320, Math.max(120, title.length * 9 + 20))}px`, minWidth: 40, maxWidth: '100%',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}
          />
        ) : (
          <span className="mono fx-mobile-hide" style={{ fontSize: 13, fontWeight: 700, minWidth: 0, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        )}
        {adding === 'busy' && (
          <span role="status" aria-label="Adding" style={{ width: 13, height: 13, flexShrink: 0, border: '2px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'fx-spin .8s linear infinite' }} />
        )}
        {adding === 'done' && (
          <svg role="status" aria-label="Added" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2f9e44" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, animation: 'fx-pop .2s ease-out' }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        )}
        {saveLabel && (
          save === 'unauth' ? (
            <a href="/api/auth/login" className="mono fx-mobile-hide" style={{ fontSize: 11, color: 'var(--accent)', marginLeft: 2, flexShrink: 0, textDecoration: 'underline' }}>· {saveLabel}</a>
          ) : (
            <span className="fx-mobile-hide" style={{ fontSize: 11, color: SAVE_ERROR_STATES.has(save) ? 'var(--accent)' : 'var(--muted)', marginLeft: 2, flexShrink: 0 }}>· {saveLabel}</span>
          )
        )}
      </div>
      {/* A read-only board is otherwise indistinguishable from an editable one -
          the session just expired, or you are on a phone - and every edit dies
          silently. Say which, and offer the way back in. */}
      {readOnly && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: '4px 10px', boxShadow: 'var(--shadow-sm)', pointerEvents: 'auto' }}>
          <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', color: 'var(--muted)' }}>READ-ONLY</span>
          {readOnly === 'auth'
            ? <a href="/api/auth/login" className="mono" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', color: 'var(--accent)' }}>SIGN IN TO EDIT</a>
            : <span className="mono fx-mobile-hide" style={{ fontSize: 10.5, color: 'var(--muted)' }}>desktop only</span>}
        </div>
      )}
      <div style={{ flex: 1 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: '4px 6px', boxShadow: 'var(--shadow-sm)', pointerEvents: 'auto' }}>
        {/* Your most-used tools, one click each; the bottom-left + has them all. */}
        {quickTools.map((t) => (
          <button key={t.key} onClick={() => onQuickTool(t)} title={t.label} aria-label={t.label} style={iconBtn}>
            {t.glyph ? <span style={{ fontSize: 15 }}>{t.glyph}</span> : <Icon name={t.icon} size={16} />}
          </button>
        ))}
        {quickTools.length > 0 && <span aria-hidden style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 4px' }} />}
        <ZoomPct />
        {canEdit && <button onClick={undo} disabled={!canUndo} title="Undo (Cmd/Ctrl+Z)" style={dim(canUndo)}><Icon name="undo" size={16} /></button>}
        {canEdit && <button onClick={redo} disabled={!canRedo} title="Redo (Cmd/Ctrl+Shift+Z)" style={dim(canRedo)}><Icon name="redo" size={16} /></button>}
        <button onClick={onFit} title="Fit to view" style={iconBtn}><Icon name="fit" size={16} /></button>
      </div>
      <button onClick={onFormat} title="Format" aria-pressed={Boolean(formatOpen)} style={{
        display: 'flex', alignItems: 'center', gap: 7, height: 37, padding: '0 14px', flexShrink: 0, borderRadius: 10,
        background: formatOpen ? 'var(--panel-2)' : 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)',
        color: 'var(--text)', cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', pointerEvents: 'auto',
      }}><Icon name="sliders" size={16} />Format</button>
    </div>
  )
}

// The Format panel's Board tab: add, export and display, kept out of the top bar.
export function BoardActions({ canEdit, onExport, onAddImage, onAddSticker, onPickTheme, themeName, onDeleteBoard, onEnlargePhotos }) {
  return (
    <>
      {canEdit && (
        <SBlock title="Add">
          <Tiles>
            <Tile icon="image" label="Image" title="Add image" onClick={onAddImage} />
            <Tile icon="sticker" label="Sticker" title="Add sticker" onClick={onAddSticker} />
          </Tiles>
        </SBlock>
      )}
      {onEnlargePhotos && (
        <SBlock title="Photos">
          <WideBtn icon="image" label="Make photos readable" onClick={onEnlargePhotos} />
        </SBlock>
      )}
      <SBlock title="Export">
        <Tiles>
          <Tile icon="download" label="PNG" title="Export PNG" onClick={onExport} />
        </Tiles>
      </SBlock>
      <SBlock title="Theme">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {[['white', 'White', '#ffffff'], ['light', 'Board', '#e0cfa6'], ['dark', 'Dark', '#0b0b0c']].map(([k, label, sw]) => (
            <button key={k} onClick={() => onPickTheme(k)} aria-pressed={themeName === k} title={`${label} theme`} style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '9px 4px 7px', borderRadius: 8, cursor: 'pointer',
              fontFamily: 'inherit', border: `1.5px solid ${themeName === k ? BLUE : 'var(--border)'}`,
              background: themeName === k ? 'var(--pick-bg)' : 'var(--panel)',
            }}>
              <span style={{ width: 34, height: 22, borderRadius: 5, background: sw, border: '1px solid rgba(128,128,128,.55)' }} />
              <span style={{ fontSize: 11, fontWeight: themeName === k ? 700 : 500, color: themeName === k ? BLUE : 'var(--text)' }}>{label}</span>
            </button>
          ))}
        </div>
      </SBlock>
      {onDeleteBoard && (
        <SBlock title="Danger">
          <WideBtn icon="trash" label="Delete board" onClick={onDeleteBoard} danger />
        </SBlock>
      )}
    </>
  )
}

// The Share tab: the public link and its passcode lock.
export function ShareActions({ onShare, hasPasscode, passcode, onSetPasscode }) {
  return (
    <>
      <SBlock title="Public link">
        {onShare
          ? <WideBtn icon="share" label="Copy share link" onClick={onShare} />
          : <span style={{ fontSize: 12, color: 'var(--muted)' }}>Save the board first to get a link.</span>}
      </SBlock>
      {onSetPasscode && (
        <SBlock title="Lock">
          <PasscodeSection hasPasscode={hasPasscode} passcode={passcode} onSave={onSetPasscode} />
        </SBlock>
      )}
    </>
  )
}

// Floating actions when several nodes are multi-selected.
export function MultiSelectBar({ count, onChain, onFan, onGroup }) {
  return (
    <div className="fx-noexport" style={{
      position: 'absolute', top: 96, left: '50%', transform: 'translateX(-50%)', zIndex: 'var(--z-chrome)',
      display: 'flex', alignItems: 'center', gap: 6, padding: 5, borderRadius: 999,
      background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)',
    }}>
      <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', padding: '0 6px' }}>{count} selected</span>
      <button onClick={onChain} style={pillBtn} title="Thread them into one path">Chain</button>
      <button onClick={onFan} style={pillBtn} title="Thread the biggest asset out to the rest">Fan</button>
      <button onClick={onGroup} style={{ ...pillBtn, background: 'var(--accent-fill)', color: 'var(--accent-ink)', border: 'none' }}><Icon name="group" size={14} /> Group</button>
    </div>
  )
}
