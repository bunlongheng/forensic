// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import { useAddContent } from "../../src/hooks/useAddContent.js";

afterEach(cleanup);

// jsdom has no hit testing; nothing in these tests is parked under the chrome.
document.elementFromPoint = () => null;

// The board wrapper's box. screenToFlowPosition is the identity here, so a screen
// coordinate in a test IS the board coordinate it lands on.
const RECT = { left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 };

function setup({ canEdit = true, readOnly = null } = {}) {
  const setNodes = vi.fn(), showToast = vi.fn();
  const click = vi.fn();
  const fabRef = { current: { getBoundingClientRect: () => ({ left: 40, top: 700, width: 46, height: 46 }) } };
  const wrapRef = { current: { getBoundingClientRect: () => RECT } };
  const fileRef = { current: { click } };
  const screenToFlowPosition = (p) => ({ x: p.x, y: p.y });
  const { result } = renderHook(() => useAddContent({
    canEdit, readOnly, setNodes, showToast, screenToFlowPosition, wrapRef, fabRef, fileRef,
  }));
  // Run a setNodes updater against `nds` and hand back the new node list.
  const applied = (nds = [], call = 0) => setNodes.mock.calls[call][0](nds);
  return { result, setNodes, showToast, click, applied };
}

const dropEvent = (over) => ({
  preventDefault: vi.fn(), clientX: 300, clientY: 200,
  dataTransfer: { files: [], getData: (k) => (k === "text/uri-list" ? "https://example.com/x" : ""), ...over },
});

describe("useAddContent", () => {
  it("pins a dragged link as an exhibit card where it was dropped", () => {
    const { result, showToast, applied } = setup();
    act(() => { result.current.onDrop(dropEvent()); });
    const [node] = applied([]);
    expect(node.type).toBe("file");
    expect(node.position).toEqual({ x: 300, y: 200 });
    expect(node.data.url).toBe("https://example.com/x");
    expect(node.data.editable).toBe(true);
    expect(node.className).toBe("fx-new");
    expect(showToast).not.toHaveBeenCalled();
  });

  it("a second exhibit on the same spot steps down instead of burying the first", () => {
    const { result, applied } = setup();
    act(() => { result.current.addLink({ kind: "link", url: "u" }, { x: 10, y: 10 }); });
    const sitting = [{ id: "f1", type: "file", position: { x: 10, y: 10 } }];
    const [, added] = applied(sitting);
    expect(added.position).toEqual({ x: 34, y: 118 });
  });

  it("refuses a drop on a read-only board and says why", () => {
    const { result, setNodes, showToast } = setup({ canEdit: false, readOnly: "auth" });
    act(() => { result.current.onDrop(dropEvent()); });
    expect(setNodes).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith("Sign in to edit this board");
  });

  it("centerPos lands in the middle of the wrapper", () => {
    const { result } = setup();
    expect(result.current.centerPos()).toEqual({ x: 500, y: 400 });
  });

  it("pastePos falls back to the centre until the pointer has moved, then follows it", () => {
    const { result } = setup();
    expect(result.current.pastePos()).toEqual({ x: 500, y: 400 });
    act(() => { window.dispatchEvent(new MouseEvent("pointermove", { clientX: 120, clientY: 90 })); });
    expect(result.current.pastePos()).toEqual({ x: 120, y: 90 });
  });

  it("the top bar offers the 4 most-used tools, defaulting to note, sticky, text, photo", () => {
    localStorage.removeItem("forensic-tool-uses");
    const { result, applied } = setup();
    expect(result.current.quickTools.map((t) => t.key)).toEqual(["clip", "note", "text", "image"]);
    act(() => { result.current.pickQuickTool(result.current.quickTools[0]); });
    expect(applied([])[0].data.autoEdit).toBe(true); // a quick note opens for typing
    // Using a tool twice moves it to the front.
    const stamp = { key: "stamp", extra: { label: "SECRET" } };
    act(() => { result.current.pickQuickTool(stamp); });
    act(() => { result.current.pickQuickTool(stamp); });
    expect(result.current.quickTools[0].key).toBe("stamp");
    expect(result.current.quickTools).toHaveLength(4);
  });

  it("the ring opens over the fab (clamped on-screen)", () => {
    const { result } = setup();
    act(() => { result.current.openRingAtFab(); });
    // The fab sits at (63, 723); RING_SAFE keeps the whole ring in a 1024x768
    // jsdom window, so the summon point is pulled up to y = 768 - 148.
    expect(result.current.ring).toMatchObject({ x: 148, y: 620, n: 1 });
  });

  it("the ring opens mid-canvas and drops the picked tool on its own spot", () => {
    const { result, applied } = setup();
    act(() => { result.current.openRingAtCenter(); });
    const { x, y } = result.current.ring;
    act(() => { result.current.pickRingTool({ key: "stamp", extra: { label: "SECRET" } }); });
    const [node] = applied([]);
    expect(node.type).toBe("stamp");
    expect(node.position).toEqual({ x, y });
    expect(node.data.label).toBe("SECRET");
  });

  it("the Photo choice opens the file picker instead of adding a node", () => {
    const { result, setNodes, click } = setup();
    act(() => { result.current.openRingAtCenter(); });
    act(() => { result.current.pickRingTool({ action: "image" }); });
    expect(click).toHaveBeenCalledTimes(1);
    expect(setNodes).not.toHaveBeenCalled();
    act(() => { result.current.closeRing(); });
    expect(result.current.ring).toBeNull();
  });
});
