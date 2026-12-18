import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ReactFlow, ReactFlowProvider, MiniMap,
  useNodesState, useEdgesState, addEdge, useReactFlow,
} from '@xyflow/react'
// React Flow's stylesheet rides the LAZY board chunk, not the entry: 15 kB of CSS
// that sign-in and the gallery never paint a single rule of.
import '@xyflow/react/dist/style.css'
import { FloatingEdge } from '../components/FloatingEdge.jsx'
import { Icon } from '../components/Icon.jsx'
import { Inspector } from '../components/Inspector.jsx'
import { Decorations } from '../components/Decorations.jsx'
import { CursorTools } from '../components/CursorTools.jsx'
import { SnapGuides } from '../components/SnapGuides.jsx'
import { BoardTopBar, MultiSelectBar, BoardActions, ShareActions } from '../components/BoardTopBar.jsx'
import { makeThumbnail } from '../lib/thumbnail.js'
import { TOOL_ITEMS } from '../lib/tools.js'
// Every node type - its renderer, defaults, inspector panel and ring entry -
// is declared once in the registry; this view just reads the renderer map off it.
import { NODE_TYPES } from '../lib/nodeTypes.js'
import { PHOTO_MAX_W } from '../lib/constants.js'
import {
  withEditable, boardSnapshot, arrangeZ,
  groupNodes, ungroupNodes, enlargePhotos, threadPairs, addThreads, styleNodes, styleEdges,
} from '../lib/boardGraph.js'
import { useBoardPersistence } from '../hooks/useBoardPersistence.js'
import { useUndoRedo } from '../hooks/useUndoRedo.js'
import { useNodeClipboard } from '../hooks/useNodeClipboard.js'
import { useAddContent } from '../hooks/useAddContent.js'
import { useLineUp } from '../hooks/useLineUp.js'
import { useBoardShortcuts } from '../hooks/useBoardShortcuts.js'
import { useBoardExport } from '../hooks/useBoardExport.js'

const EDGE_TYPES = { floating: FloatingEdge }

function BoardInner({ board, canEdit, readOnly, theme, themeName, onPickTheme, onBack, showToast, hasPasscode, passcode, onSetPasscode, onDeleteBoard }) {
  const [nodes, setNodes, onNodesChange] = useNodesState(withEditable(board.nodes || [], canEdit))
  const [edges, setEdges, onEdgesChange] = useEdgesState(board.edges || [])
  const [title, setTitle] = useState(board.title || 'Untitled Board')
  const { screenToFlowPosition, flowToScreenPosition, fitView, setViewport, updateNodeData, getViewport, deleteElements } = useReactFlow()
  const [sel, setSel] = useState(null) // { kind:'note'|'image'|'edge', id }
  // The Format panel (tabs: Item | Board). It opens on its own for a selected
  // note or line; a photo waits for its own Format button; the toolbar's Format
  // button toggles it. `hidden` lets that button close an auto-opened panel.
  const [fmt, setFmt] = useState({ open: false, hidden: false, tab: 'style' })
  const selIdRef = useRef(null)
  useEffect(() => {
    const onFmt = () => setFmt((f) => (f.open && f.tab === 'style' ? { ...f, open: false } : { open: true, hidden: false, tab: 'style' }))
    window.addEventListener('fx-format', onFmt)
    return () => window.removeEventListener('fx-format', onFmt)
  }, [])
  const [multiCount, setMultiCount] = useState(0) // # of selected top-level nodes (for Group)
  const wrapRef = useRef(null)
  const fileRef = useRef(null)
  const fabRef = useRef(null)          // bottom-left ring summon

  // CMD/SHIFT drag line-up: the snap guides, the dashed size ghost, and `busy`
  // (a drag or resize in flight), which is what freezes the snapshot below.
  const { busy, guides, ghost, hintBox, onDragStart, onDragStop, onNodeDrag, onNodesChangeSnap } =
    useLineUp({ canEdit, nodes, edges, setNodes, onNodesChange, flowToScreenPosition, getViewport })

  // `content` mirrors nodes/edges for snapshot purposes, EXCEPT while a drag or
  // resize is in flight, when it stays pinned to the pre-drag value and catches up
  // the instant the gesture ends - otherwise the whole board (incl. base64 image
  // data) got re-stringified, and useUndoRedo re-recorded, on every frame of a
  // drag. Adjusted directly during render (React's documented pattern), not in an
  // effect, so it never lags a frame behind.
  const [content, setContent] = useState({ nodes, edges })
  if (!busy && (nodes !== content.nodes || edges !== content.edges)) {
    setContent({ nodes, edges })
  }

  // Only re-serialize when the durable content actually changes. Without this memo
  // the whole board (incl. base64 image data) was re-stringified on EVERY render -
  // and zooming re-renders each frame - which is what made pan/zoom feel laggy.
  const snapshot = useMemo(() => boardSnapshot({ title, nodes: content.nodes, edges: content.edges }), [title, content])

  // Rewrite the live board from a parsed snapshot (undo/redo, draft restore).
  const restore = useCallback((d) => {
    setTitle(d.title || 'Untitled Board')
    setNodes(withEditable(d.nodes || [], canEdit))
    setEdges(d.edges || [])
    setSel(null)
  }, [setNodes, setEdges, canEdit])

  // Snapshots the live canvas fitted to the whole board. The fit is an override
  // passed to the capture, not a real viewport move, so the owner's zoom and pan
  // stay exactly where they are.
  const contentRef = useRef(content)
  useEffect(() => { contentRef.current = content }, [content])
  const makeThumb = useCallback(
    () => makeThumbnail(contentRef.current.nodes, theme.canvas),
    [theme.canvas],
  )

  const { save, pushThumb } = useBoardPersistence({ board, canEdit, snapshot, restore, fitView, showToast, makeThumb })
  const { undo, redo, canUndo, canRedo } = useUndoRedo({ snapshot, canEdit, restore })

  const fit = useCallback(() => fitView({ padding: 0.04, duration: 400 }), [fitView])

  // Everything that puts something new on the board: drop, paste, the file
  // picker, dragged links, and the tool ring.
  const {
    addFiles, addLink, addNodeOfType, centerPos, pastePos, adding,
    onDrop, onDragOver,
    ring, pickRingTool, closeRing, openRingAtFab, quickTools, pickQuickTool,
  } = useAddContent({ canEdit, readOnly, setNodes, showToast, screenToFlowPosition, wrapRef, fabRef, fileRef })

  useNodeClipboard({ canEdit, readOnly, nodes, setNodes, edges, setEdges, addFiles, addLink, pastePos, showToast })

  // Ignore self-connections - a thread from a node back to itself collapses to a
  // stray pin in the middle of the card (no visible string). Only wire two cards.
  const onConnect = useCallback((c) => {
    if (c.source === c.target) return
    setEdges((eds) => addEdge(c, eds))
  }, [setEdges])

  const arrange = useCallback((nodeId, dir) => setNodes((nds) => arrangeZ(nds, nodeId, dir)), [setNodes])
  const groupSelected = useCallback(() => setNodes(groupNodes), [setNodes])
  const hasPhotos = nodes.some((n) => n.type === 'image')
  const enlarge = useCallback(() => {
    setNodes((nds) => enlargePhotos(nds, PHOTO_MAX_W))
    requestAnimationFrame(() => requestAnimationFrame(() => fit()))
  }, [setNodes, fit])
  const ungroupSelected = useCallback(() => setNodes(ungroupNodes), [setNodes])

  // Auto-thread the selected assets: 'chain' (nearest-neighbour path) or 'fan' (hub -> rest).
  const connectSelected = useCallback((mode) => {
    const pairs = threadPairs(nodes.filter((n) => n.selected && !n.parentId), mode)
    if (pairs.length) setEdges((eds) => addThreads(eds, pairs))
  }, [nodes, setEdges])

  useBoardShortcuts({ canEdit, nodes, groupSelected, ungroupSelected })

  // Memoized: zoom/pan re-renders every frame (zoomPct), so keep these arrays
  // referentially stable unless their inputs change - React Flow then skips diffing.
  // Stable object/function props for <ReactFlow>: a fresh literal on every render
  // makes React Flow re-run its own prop diffing for nothing.
  const onSelectionChange = useCallback(({ nodes: ns, edges: es }) => {
    const next = ns.length === 1
      ? { kind: ns[0].type, id: ns[0].id }
      : es.length === 1 ? { kind: 'edge', id: es[0].id } : null
    // Return the SAME reference when unchanged so React bails out - otherwise
    // a fresh object every fire loops against the glow re-render.
    setSel((prev) => (prev?.id === next?.id && prev?.kind === next?.kind ? prev : next))
    if ((next?.id ?? null) !== selIdRef.current) {
      selIdRef.current = next?.id ?? null
      // A new pick shows its own properties when the panel is already open;
      // otherwise the panel goes back to its default (closed for photos).
      setFmt((f) => (next ? { open: f.open, hidden: false, tab: 'style' } : (f.open && f.tab === 'board' ? f : { open: false, hidden: false, tab: 'style' })))
    }
    setMultiCount(ns.filter((n) => !n.parentId).length)
  }, [])
  const connectionLineStyle = useMemo(() => ({ stroke: theme.accent, strokeWidth: 2.4 }), [theme.accent])
  const minimap = useMemo(() => ({
    mask: themeName === 'dark' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.55)',
    style: { background: theme.minimapBg, border: `1px solid ${theme.panelBorder}`, right: 42, bottom: 42, width: 118, height: 82 },
  }), [themeName, theme.minimapBg, theme.panelBorder])

  const styledNodes = useMemo(() => styleNodes(nodes), [nodes])
  const styledEdges = useMemo(() => styleEdges(edges, sel, theme.accent), [edges, sel, theme.accent])

  const { exportPng, share } = useBoardExport({
    boardId: board.id, title, wrapRef, canvasColor: theme.canvas, showToast, fitView, getViewport, setViewport,
    onShared: canEdit ? pushThumb : undefined,
  })

  // The item the Format panel edits (editors only), and whether the panel shows.
  const itemEl = canEdit && sel ? (sel.kind === 'edge' ? edges.find((e) => e.id === sel.id) : nodes.find((n) => n.id === sel.id)) : null
  const fmtVisible = fmt.open || (Boolean(itemEl) && sel.kind !== 'image' && !fmt.hidden)

  return (
    <div ref={wrapRef} style={{ position: 'fixed', inset: 0, background: theme.canvas }}
      onDrop={onDrop} onDragOver={onDragOver}>
      {/* Crumpled-paper warp used by images with the Wrinkle option on. */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
        <filter id="fx-wrinkle" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence type="fractalNoise" baseFrequency="0.014 0.016" numOctaves="3" seed="8" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <ReactFlow
        nodes={styledNodes}
        edges={styledEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={canEdit ? onNodesChangeSnap : undefined}
        onEdgesChange={canEdit ? onEdgesChange : undefined}
        onConnect={onConnect}
        onSelectionChange={onSelectionChange}
        onNodeDrag={canEdit ? onNodeDrag : undefined}
        onNodeDragStart={onDragStart}
        onNodeDragStop={onDragStop}
        onSelectionDragStart={onDragStart}
        onSelectionDragStop={onDragStop}
        colorMode={themeName}
        connectionMode="loose"
        connectionLineType="straight"
        connectionLineStyle={connectionLineStyle}
        connectionRadius={34}
        zoomOnDoubleClick={false}
        minZoom={0.02}
        maxZoom={40}
        nodesDraggable={canEdit}
        nodesConnectable={canEdit}
        elementsSelectable={canEdit}
        deleteKeyCode={canEdit ? ['Backspace', 'Delete'] : null}
        selectionOnDrag={canEdit}
        panOnScroll
        panOnScrollSpeed={1}
        proOptions={{ hideAttribution: true }}
      >
        <SnapGuides guides={guides} color={theme.accent} />
        <MiniMap
          className="fx-minimap fx-mobile-hide" pannable zoomable position="bottom-right"
          maskColor={minimap.mask}
          style={minimap.style}
          nodeColor={theme.minimapNode}
          nodeStrokeColor={theme.accent}
        />
      </ReactFlow>

      {/* CMD line-up: a dashed ghost at the height of the nearest photo. */}
      {hintBox && (
        <div className="fx-noexport" style={{
          position: 'fixed', left: hintBox.left, top: hintBox.top,
          width: hintBox.width, height: hintBox.height,
          border: `2px dashed ${theme.accent}`, borderRadius: 3,
          pointerEvents: 'none', zIndex: 6,
        }}>
          <span className="mono" style={{
            position: 'absolute', left: 0, top: -25, whiteSpace: 'nowrap',
            background: theme.accent, color: '#fff', fontSize: 10, fontWeight: 700,
            letterSpacing: 0.4, padding: '3px 7px', borderRadius: 4,
          }}>
            {ghost.same ? `lined up - height ${ghost.h}` : `line up - height ${ghost.h}`}
          </span>
        </div>
      )}

      {/* Empty-state hint. A read-only viewer gets it too - an empty corkboard
          with no caption reads as a page that failed to load. */}
      {nodes.length === 0 && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
          <div style={{ textAlign: 'center', color: theme.muted, animation: 'fx-rise .5s both' }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>🧵</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.04em', color: theme.text }}>
              {canEdit ? 'DROP EVIDENCE ONTO THE BOARD' : 'NOTHING PINNED HERE YET'}
            </div>
            {canEdit ? (
              <>
                <div style={{ fontSize: 13, marginTop: 6 }}>Drag in images, PDFs, audio or links or paste from the clipboard.</div>
                <div style={{ fontSize: 13, marginTop: 2 }}>Drag from a node's edge to wire connections.</div>
              </>
            ) : (
              <div style={{ fontSize: 13, marginTop: 6 }}>This board has no evidence on it yet.</div>
            )}
          </div>
        </div>
      )}

      {/* Add menu (text / callout / circle / person / stamp / redact /
          crosshair / draw / group) */}
      {canEdit && <CursorTools key={ring ? ring.n : "shut"} at={ring} items={TOOL_ITEMS} onPick={pickRingTool} onClose={closeRing} />}

      {/* Bottom-left summon: a ghost until you reach for it, then a real button.
          The same ring the toolbar + opens, for the times your hand is on the
          mouse and not the keyboard. */}
      {canEdit && (
        <button
          ref={fabRef} className="fx-noexport fx-fab" onClick={openRingAtFab}
          aria-label="Open add tools" title="Add to board"
          style={{
            position: 'absolute', zIndex: 9,
            left: 'calc(42px + env(safe-area-inset-left))', bottom: 'calc(42px + env(safe-area-inset-bottom))',
            width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', cursor: 'pointer',
            background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)',
            boxShadow: 'var(--shadow)', padding: 0,
          }}
        >
          <Icon name="plus" size={21} />
        </button>
      )}

      <BoardTopBar
        canEdit={canEdit} readOnly={readOnly} title={title} onTitle={setTitle} save={save} adding={adding} onBack={onBack}
        undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo}
        onFit={fit} quickTools={canEdit ? quickTools : []} onQuickTool={pickQuickTool}
        formatOpen={fmtVisible} onFormat={() => setFmt((f) => (fmtVisible
          ? { ...f, open: false, hidden: true }
          : { open: true, hidden: false, tab: itemEl ? 'style' : 'board' }))}
      />
      {canEdit && <input ref={fileRef} type="file" accept="image/*,application/pdf,audio/*,video/*,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.md" multiple hidden
        onChange={(e) => { if (e.target.files?.length) addFiles(e.target.files, centerPos()); e.target.value = '' }} />}

      {canEdit && multiCount >= 2 && (
        <MultiSelectBar count={multiCount} onChain={() => connectSelected('chain')} onFan={() => connectSelected('fan')} onGroup={groupSelected} />
      )}

      {/* ── Inspector (right panel) ─────────────────────────────────────────── */}
      {fmtVisible && (
        <Inspector
          tab={fmt.tab} onTab={(tab) => setFmt((f) => ({ ...f, open: true, tab }))}
          onClose={() => setFmt((f) => ({ ...f, open: false, hidden: true }))}
          kind={itemEl ? sel.kind : null} data={itemEl?.data || {}}
          onNode={(patch) => updateNodeData(sel.id, patch)}
          onEdge={(patch) => setEdges((eds) => eds.map((x) => (x.id === sel.id ? { ...x, data: { ...x.data, ...patch } } : x)))}
          onArrange={(dir) => arrange(sel.id, dir)}
          onUngroup={ungroupSelected}
          onDelete={() => deleteElements(sel.kind === 'edge' ? { edges: [{ id: sel.id }] } : { nodes: [{ id: sel.id }] })}
          board={(
            <BoardActions
              canEdit={canEdit} onExport={exportPng}
              onAddImage={() => fileRef.current?.click()} onAddSticker={() => addNodeOfType('sticker', centerPos())}
              onPickTheme={onPickTheme} themeName={themeName}
              onDeleteBoard={onDeleteBoard ? () => onDeleteBoard(nodes.length) : null}
              onEnlargePhotos={canEdit && hasPhotos ? enlarge : null}
            />
          )}
          share={<ShareActions onShare={board.id ? share : null} hasPasscode={hasPasscode} passcode={passcode} onSetPasscode={onSetPasscode} />}
        />
      )}

      {/* Fixed board frame. Window-anchored, pointer-events off, so the corkboard
          still pans/zooms inside. */}
      {canEdit && themeName === 'light' && <Decorations />}

    </div>
  )
}

export default function Board(props) {
  return (
    <ReactFlowProvider>
      <BoardInner {...props} />
    </ReactFlowProvider>
  )
}
