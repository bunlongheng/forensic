import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fileToImage, isImageFile } from '../lib/image.js'
import { uploadImage } from '../lib/api.js'
import { fileToAttachment, parseLink, isStickies, ATTACH_MAX, prettySize } from '../lib/attach.js'
import { addNode, uid } from '../lib/boardGraph.js'
import { RING_SAFE } from '../components/CursorTools.jsx'
import { TOOL_ITEMS } from '../lib/tools.js'
import {
  IMAGE_MAX, CASCADE_PX, FILE_CARD_W, PHOTO_MAX_W,
  VIEWPORT_FALLBACK_W, VIEWPORT_FALLBACK_H,
} from '../lib/constants.js'

// Everything that puts something NEW on the board: dropped/pasted/picked files,
// dragged links, the tool ring, and double-tap-to-note. Lifted out of Board.jsx
// whole - same handlers, same dependencies - so the view is wiring and JSX.

// An exhibit pins exactly where you pasted it - unless another one is already
// sitting on that spot, in which case it steps down the page (a card is ~96px
// tall) so the one underneath keeps its Open button. That covers both a second
// paste at the same point and several files arriving in one paste. Capped, so a
// pile never walks off the board.
const EXHIBIT_STEP = 108
function freeSpot(at, nds) {
  const p = { ...at }
  for (let i = 0; i < 6; i++) {
    const taken = nds.some((n) => n.type === 'file' && !n.parentId
      && Math.abs(n.position.x - p.x) < 8 && Math.abs(n.position.y - p.y) < 8)
    if (!taken) break
    p.x += 24
    p.y += EXHIBIT_STEP
  }
  return p
}

// The top bar's favourite tools: the most-used QUICK_COUNT, counted per device.
const USES_KEY = 'forensic-tool-uses'
const QUICK_COUNT = 4
const QUICK_DEFAULT = ['clip', 'note', 'text', 'image']
const PHOTO_TOOL = { key: 'image', icon: 'image', label: 'Photo', action: 'image' }

export function useAddContent({ canEdit, readOnly, setNodes, showToast, screenToFlowPosition, wrapRef, fabRef, fileRef }) {
  const cursorRef = useRef(null) // last pointer position, screen coords (null until the mouse moves)

  // Quiet feedback instead of a toast: 'busy' spins next to the board title while
  // anything is being added, 'done' shows a check for a moment, then it clears.
  const [adding, setAdding] = useState(null)
  const inFlight = useRef(0)
  const doneTimer = useRef(0)
  const track = useCallback(async (work) => {
    inFlight.current++
    clearTimeout(doneTimer.current)
    setAdding('busy')
    try { return await work() } finally {
      if (--inFlight.current === 0) {
        setAdding('done')
        doneTimer.current = setTimeout(() => setAdding(null), 1400)
      }
    }
  }, [])
  useEffect(() => () => clearTimeout(doneTimer.current), [])

  // A just-added node blinks a white outline twice, then drops the class so it
  // is never saved with the board.
  const flash = useCallback((ids) => {
    if (!ids.length) return
    setTimeout(() => setNodes((nds) => nds.map((n) => (ids.includes(n.id) ? { ...n, className: undefined } : n))), 1300)
  }, [setNodes])

  const addImageFiles = useCallback((files, at) => track(async () => {
    const imgs = [...files].filter(isImageFile)
    if (!imgs.length) return
    let i = 0
    const added = []
    for (const file of imgs) {
      try {
        // An oversized GIF is re-encoded in a worker; the title spinner covers it.
        const { src, width, height } = await fileToImage(file)
        // The bytes go to their own row and the node keeps a URL. Inline base64
        // is what put a hard ~4 MB ceiling on a whole board and made every
        // autosave re-send every photo on it.
        //
        // If the upload fails - offline, signed out, a 413 - fall back to the
        // inline data URL. A photo that saves the old way beats a photo that
        // never lands, and the board renders either shape identically.
        let stored = src
        try {
          const up = await uploadImage(src)
          if (up?.url) stored = up.url
        } catch { /* keep the data URL; a node's src is just a string */ }
        const w = Math.round(Math.min(PHOTO_MAX_W, Math.max(FILE_CARD_W, width / (window.devicePixelRatio || 1))))
        const h = Math.max(60, Math.round((w * height) / width))
        const pos = { x: at.x + i * CASCADE_PX, y: at.y + i * CASCADE_PX }
        const id = uid('img')
        setNodes((nds) => nds.concat({
          id, type: 'image', position: pos, className: 'fx-new',
          style: { width: w, height: h },
          data: { src: stored, editable: true },
        }))
        added.push(id)
        i++
      } catch (err) {
        showToast(err?.code === 'too-large'
          ? `${file.name} is still over ${prettySize(IMAGE_MAX)} after shrinking - pin a link to it instead`
          : err?.code === 'no-shrink'
            ? `${file.name} is over ${prettySize(IMAGE_MAX)} and this browser cannot shrink GIFs - use Chrome, or pin a link`
            : 'Could not read an image')
      }
    }
    flash(added)
  }), [setNodes, showToast, track, flash])

  // Everything that is NOT a photo - a PDF, an audio or video file, a document -
  // becomes one exhibit card you click to open. The bytes ride in the board JSON,
  // so an oversized file is refused up front with the reason, not a failed save.
  const addAttachFiles = useCallback((files, at) => track(async () => {
    const added = []
    for (const file of files) {
      try {
        const data = await fileToAttachment(file)
        const id = uid('file')
        setNodes((nds) => nds.concat({
          id, type: 'file', position: freeSpot(at, nds), style: { width: FILE_CARD_W }, className: 'fx-new',
          data: { ...data, editable: true },
        }))
        added.push(id)
      } catch (err) {
        showToast(err?.code === 'too-large'
          ? `${file.name} is over ${prettySize(ATTACH_MAX)} - pin a link to it instead`
          : `Could not read ${file.name}`)
      }
    }
    flash(added)
  }), [setNodes, showToast, track, flash])

  // One entry point for dropped/pasted/picked files: photos pin as photos,
  // everything else pins as an exhibit card.
  const addFiles = useCallback((files, at) => {
    const list = [...files]
    const imgs = list.filter(isImageFile)
    const rest = list.filter((f) => !isImageFile(f))
    if (imgs.length) addImageFiles(imgs, at)
    if (rest.length) addAttachFiles(rest, imgs.length ? { x: at.x + 40, y: at.y + 40 } : at)
  }, [addImageFiles, addAttachFiles])

  // A pasted (or dragged) URL lands as a link card - click its icon to open it.
  const addLink = useCallback((link, at) => {
    const id = uid('file')
    setNodes((nds) => nds.concat({
      id, type: 'file', position: freeSpot(at, nds), style: { width: FILE_CARD_W }, className: 'fx-new',
      data: { ...link, editable: true },
    }))
    flash([id])
    // A Stickies note link reads as the note's title in its folder color. The title
    // swaps in only while the card still shows the URL label, so a rename wins.
    if (isStickies(link.url)) {
      fetch(`/api/link-title?url=${encodeURIComponent(link.url)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => (j?.title || j?.color) && setNodes((nds) => nds.map((n) => (n.id !== id ? n : { ...n, data: {
          ...n.data,
          ...(j.title && n.data.name === link.name ? { name: j.title } : {}),
          ...(j.color ? { color: j.color } : {}),
        } }))))
        .catch(() => {})
    }
  }, [setNodes, flash])

  const addNodeOfType = useCallback((type, at, extra, exact) => setNodes((nds) => addNode(nds, type, at, extra, exact)), [setNodes])

  const centerPos = useCallback(() => {
    const r = wrapRef.current?.getBoundingClientRect()
    return screenToFlowPosition({
      x: (r?.left || 0) + (r?.width || VIEWPORT_FALLBACK_W) / 2,
      y: (r?.top || 0) + (r?.height || VIEWPORT_FALLBACK_H) / 2,
    })
  }, [screenToFlowPosition, wrapRef])

  // Where a paste lands: on the pointer, so what you paste appears where you are
  // looking. Falls back to the middle of the view when the mouse has not moved
  // yet, has left the canvas, or is parked over the chrome (toolbar, inspector,
  // minimap) - dropping a card under a panel would look like nothing happened.
  const pastePos = useCallback(() => {
    const c = cursorRef.current
    const r = wrapRef.current?.getBoundingClientRect()
    const inside = c && r && c.x >= r.left && c.x <= r.right && c.y >= r.top && c.y <= r.bottom
    if (!inside) return centerPos()
    if (document.elementFromPoint(c.x, c.y)?.closest('.fx-noexport')) return centerPos()
    return screenToFlowPosition(c)
  }, [centerPos, screenToFlowPosition, wrapRef])

  const onDrop = useCallback((e) => {
    e.preventDefault()
    if (!canEdit) {
      if (readOnly) showToast(readOnly === 'auth' ? 'Sign in to edit this board' : 'Read-only on this device')
      return
    }
    const at = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    if (e.dataTransfer.files?.length) { addFiles(e.dataTransfer.files, at); return }
    // A link dragged in from another tab/app.
    const link = parseLink(e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text'))
    if (link) addLink(link, at)
  }, [canEdit, readOnly, showToast, screenToFlowPosition, addFiles, addLink])

  const onDragOver = useCallback((e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }, [])

  // ─── Tool ring ────────────────────────────────────────────────────────────
  // Opened by the toolbar + or the corner +, never by a held key. The hold-CMD
  // summon was removed: its dwell timer raced CMD-drag line-up and every CMD
  // shortcut, so the ring bloomed when nobody asked for it. CMD on the canvas
  // now means nothing; CMD on a node still means line up.
  const [ring, setRing] = useState(null) // {x,y} in screen coords, or null
  const summonRef = useRef(0)            // bumped per summon so the ring remounts
  // The pointer is tracked for one reason: a paste lands ON THE CURSOR.
  useEffect(() => {
    if (!canEdit) return
    const track = (e) => { cursorRef.current = { x: e.clientX, y: e.clientY } }
    window.addEventListener('pointermove', track)
    return () => window.removeEventListener('pointermove', track)
  }, [canEdit])

  // Drop the picked tool on the exact spot the ring's crosshair marked.
  // How often each tool is used on this device, so the top bar can offer the
  // favourites. Until there is history it falls back to QUICK_DEFAULT order.
  const [uses, setUses] = useState(() => {
    try { return JSON.parse(localStorage.getItem(USES_KEY)) || {} } catch { return {} }
  })
  useEffect(() => { try { localStorage.setItem(USES_KEY, JSON.stringify(uses)) } catch { /* private mode */ } }, [uses])
  const quickTools = useMemo(() => {
    const rank = (k) => { const i = QUICK_DEFAULT.indexOf(k); return i < 0 ? 99 : i }
    return [PHOTO_TOOL, ...TOOL_ITEMS]
      .map((t, i) => ({ t, i }))
      .sort((a, b) => (uses[b.t.key] || 0) - (uses[a.t.key] || 0) || rank(a.t.key) - rank(b.t.key) || a.i - b.i)
      .slice(0, QUICK_COUNT).map((x) => x.t)
  }, [uses])

  // One way to place a tool, from the ring or the top bar. A quick note lands
  // open for typing (it is the old double-click note); Photo opens the picker.
  const placeTool = useCallback((it, at) => {
    setUses((u) => ({ ...u, [it.key]: (u[it.key] || 0) + 1 }))
    if (it.action === 'image' || it.key === 'image') { fileRef.current?.click(); return }
    addNodeOfType(it.key, at, it.key === 'clip' ? { ...it.extra, autoEdit: true } : it.extra, true)
  }, [addNodeOfType, fileRef])

  const pickRingTool = useCallback((it) => {
    // Do NOT clear `ring` here - the ring plays its own retract and calls
    // onClose when the sweep lands. Nulling it here unmounted it mid-animation.
    placeTool(it, screenToFlowPosition(ring))
  }, [ring, screenToFlowPosition, placeTool])
  const pickQuickTool = useCallback((it) => placeTool(it, centerPos()), [placeTool, centerPos])

  // The toolbar's + summons the ring over the middle of the canvas, so the
  // pointer path is short and there is only ever ONE tool UI to learn.
  const closeRing = useCallback(() => setRing(null), [])
  // Every summon lands here, clamped so no tool ends up off-screen.
  const openRingAt = useCallback((x, y) => {
    const clamp = (v, max) => Math.min(Math.max(v, RING_SAFE), max - RING_SAFE)
    setRing({ x: clamp(x, window.innerWidth), y: clamp(y, window.innerHeight), n: ++summonRef.current })
  }, [])
  const openRingAtCenter = useCallback(() => {
    const r = wrapRef.current?.getBoundingClientRect()
    openRingAt(
      (r?.left || 0) + (r?.width || VIEWPORT_FALLBACK_W) / 2,
      (r?.top || 0) + (r?.height || VIEWPORT_FALLBACK_H) / 2,
    )
  }, [openRingAt, wrapRef])

  // The bottom-left summon blooms the ring over itself, so the tools appear
  // under the thumb that asked for them.
  const openRingAtFab = useCallback(() => {
    const r = fabRef.current?.getBoundingClientRect()
    if (!r) return openRingAtCenter()
    openRingAt(r.left + r.width / 2, r.top + r.height / 2)
  }, [openRingAt, openRingAtCenter, fabRef])

  return {
    addFiles, addLink, addNodeOfType, centerPos, pastePos, adding,
    onDrop, onDragOver,
    ring, pickRingTool, closeRing, openRingAtCenter, openRingAtFab, quickTools, pickQuickTool,
  }
}
