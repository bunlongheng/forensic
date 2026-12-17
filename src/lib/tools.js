// The board's add-tools, as plain data, opened by the toolbar +
// - it renders the CursorTools ring.
//
// The list is DERIVED from the node registry (one `tool` per type, in registry
// order), so a new type shows up in the ring by declaring it there and nowhere
// else.

export { REGISTRY_TOOLS as TOOL_ITEMS } from './nodeRegistry.js'
