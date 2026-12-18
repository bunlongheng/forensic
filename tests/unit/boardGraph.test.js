import { describe, it, expect } from "vitest";
import { CROSSHAIR_COLORS, THREAD_COLORS } from "../../src/lib/constants.js";
import {
  enlargePhotos,
  sanitizeNodes, sanitizeEdges, withEditable, boardSnapshot, uid, nodeW, nodeH,
  newNodeSpec, addNode, duplicateNode, arrangeZ, groupNodes, ungroupNodes,
  threadPairs, addThreads, snapToConnected, matchHeightHint, styleNodes, styleEdges,
} from "../../src/lib/boardGraph.js";

const node = (id, x, y, extra = {}) => ({ id, type: "image", position: { x, y }, style: { width: 100, height: 50 }, data: {}, ...extra });

describe("sanitizeNodes", () => {
  it("strips the UI-only editable flag and transient React Flow state", () => {
    const [n] = sanitizeNodes([{ id: "a", type: "note", position: { x: 1, y: 2 }, selected: true, dragging: true, data: { text: "hi", editable: true } }]);
    expect(n).toEqual({ id: "a", type: "note", position: { x: 1, y: 2 }, style: {}, data: { text: "hi" } });
  });

  it("folds a NodeResizer size (n.width/n.height) back into style so a resize survives reload", () => {
    const [n] = sanitizeNodes([{ id: "a", type: "image", position: { x: 0, y: 0 }, width: 300, height: 200, style: { width: 100, height: 50 } }]);
    expect(n.style).toEqual({ width: 300, height: 200 });
  });

  it("keeps auto-height nodes height-less so they stay content-sized", () => {
    const [n] = sanitizeNodes([{ id: "a", type: "clip", position: { x: 0, y: 0 }, measured: { width: 210, height: 88 }, style: { width: 210 } }]);
    expect(n.style).toEqual({ width: 210 });
  });
});

describe("sanitizeEdges / withEditable / boardSnapshot", () => {
  it("drops edge selection", () => {
    expect(sanitizeEdges([{ id: "e", source: "a", target: "b", selected: true }])).toEqual([{ id: "e", source: "a", target: "b" }]);
  });

  it("withEditable stamps every node's data", () => {
    expect(withEditable([{ id: "a", data: { t: 1 } }], false)[0].data).toEqual({ t: 1, editable: false });
  });

  it("boardSnapshot is stable across selection/drag noise and defaults the title", () => {
    const a = boardSnapshot({ title: "", nodes: [node("a", 0, 0, { selected: true })], edges: [] });
    const b = boardSnapshot({ title: "", nodes: [node("a", 0, 0)], edges: [] });
    expect(a).toBe(b);
    expect(JSON.parse(a).title).toBe("Untitled Board");
  });

  it("boardSnapshot matches a plain stringify of the sanitized board (the cache is transparent)", () => {
    const board = {
      title: "Case",
      nodes: [node("a", 0, 0, { data: { src: "data:image/png;base64,AAAA" } }), node("b", 10, 20, { parentId: "a", zIndex: 4 })],
      edges: [{ id: "e", source: "a", target: "b", selected: true }],
    };
    const naive = JSON.stringify({ title: board.title, nodes: sanitizeNodes(board.nodes), edges: sanitizeEdges(board.edges) });
    expect(boardSnapshot(board)).toBe(naive);
  });

  it("boardSnapshot picks up a resize written back onto the SAME node object", () => {
    const n = node("a", 0, 0);
    const before = boardSnapshot({ title: "t", nodes: [n], edges: [] });
    n.width = 400; n.height = 300; // NodeResizer-style write, same object identity
    const after = boardSnapshot({ title: "t", nodes: [n], edges: [] });
    expect(after).not.toBe(before);
    expect(JSON.parse(after).nodes[0].style).toEqual({ width: 400, height: 300 });
  });

  it("canonicalises key order so a jsonb round trip compares equal", () => {
    // Postgres jsonb reorders object keys; without sorting, the same board read
    // back from the server produced a different snapshot string than the client's.
    const a = boardSnapshot({ title: "t", nodes: [node("a", 0, 0, { data: { label: "L", color: "#fff", zebra: 1 } })], edges: [] });
    const b = boardSnapshot({ title: "t", nodes: [node("a", 0, 0, { data: { zebra: 1, color: "#fff", label: "L" } })], edges: [] });
    expect(a).toBe(b);
  });

  it("uid is unique and prefixed", () => {
    const a = uid("img"), b = uid("img");
    expect(a).toMatch(/^img-/);
    expect(a).not.toBe(b);
  });

  it("nodeW/nodeH prefer style, then measured, then defaults", () => {
    expect(nodeW({ style: { width: 10 } })).toBe(10);
    expect(nodeW({ measured: { width: 20 } })).toBe(20);
    expect(nodeW({})).toBe(150);
    expect(nodeH({})).toBe(90);
  });
});

describe("newNodeSpec / addNode", () => {
  it("cycles profile names from what is already on the board", () => {
    const nds = [{ type: "profile" }, { type: "note" }];
    expect(newNodeSpec("profile", nds).data.name).not.toBe(newNodeSpec("profile", []).data.name);
    expect(newNodeSpec("nope", nds)).toBeNull();
  });

  it("has no spec for the retired marker and spotlight types", () => {
    for (const t of ["marker", "spotlight"]) expect(newNodeSpec(t, [])).toBeNull();
  });

  it("still specs the wax seal - boards in the wild hold wax nodes", () => {
    expect(newNodeSpec("wax", [])).toEqual({
      style: { width: 84, height: 84 },
      data: { symbol: "\u2605", color: "#8b1e3f", editable: true },
    });
  });

  it("cascades new objects and merges extra data", () => {
    const one = addNode([], "text", { x: 0, y: 0 }, { autoEdit: true });
    const two = addNode(one, "text", { x: 0, y: 0 });
    expect(one[0].position).toEqual({ x: 0, y: 0 });
    expect(one[0].data.autoEdit).toBe(true);
    expect(two[1].position).toEqual({ x: 28, y: 28 });
  });

  it("sends a container to the back of the stack, offset up-left", () => {
    const nds = addNode([node("a", 0, 0)], "container", { x: 200, y: 200 });
    expect(nds[0].type).toBe("container");
    expect(nds[0].position).toEqual({ x: 40, y: 80 });
    expect(nds[0].zIndex).toBe(0);
  });

  it("returns the same array for an unknown type", () => {
    const nds = [];
    expect(addNode(nds, "unknown", { x: 0, y: 0 })).toBe(nds);
  });
});

describe("duplicateNode / arrangeZ", () => {
  it("duplicates with a fresh id, offset and no selection", () => {
    const src = node("a", 10, 10, { selected: true, data: { src: "x" } });
    const c = duplicateNode(src);
    expect(c.id).not.toBe("a");
    expect(c.position).toEqual({ x: 40, y: 40 });
    expect(c.selected).toBe(false);
    expect(c.data).toEqual({ src: "x" });
    expect(c.data).not.toBe(src.data);
  });

  it("arrangeZ bumps past the current extremes", () => {
    const nds = [node("a", 0, 0, { zIndex: 3 }), node("b", 0, 0)];
    expect(arrangeZ(nds, "b", "front")[1].zIndex).toBe(4);
    expect(arrangeZ(nds, "b", "back")[1].zIndex).toBe(-1);
  });
});

describe("groupNodes / ungroupNodes", () => {
  const sel = () => [node("a", 100, 100, { selected: true }), node("b", 300, 200, { selected: true }), node("c", 0, 0)];

  it("wraps the selection in a container with relative child positions", () => {
    const out = groupNodes(sel());
    const g = out[0];
    expect(g.type).toBe("container");
    expect(g.position).toEqual({ x: 74, y: 74 });
    expect(g.style).toEqual({ width: 352, height: 202 });
    const a = out.find((n) => n.id === "a");
    expect(a.parentId).toBe(g.id);
    expect(a.position).toEqual({ x: 26, y: 26 });
    expect(a.selected).toBe(false);
    expect(out.find((n) => n.id === "c").parentId).toBeUndefined();
  });

  it("needs at least 2 selected top-level nodes", () => {
    const nds = [node("a", 0, 0, { selected: true })];
    expect(groupNodes(nds)).toBe(nds);
  });

  it("ungroup restores absolute positions (round-trip)", () => {
    const grouped = groupNodes(sel());
    const freed = ungroupNodes(grouped); // the new container is selected
    expect(freed.find((n) => n.type === "container")).toBeUndefined();
    expect(freed.find((n) => n.id === "a").position).toEqual({ x: 100, y: 100 });
    expect(freed.find((n) => n.id === "b").position).toEqual({ x: 300, y: 200 });
    expect(freed.find((n) => n.id === "a").parentId).toBeUndefined();
  });

  it("ungroup is a no-op without a selected container", () => {
    const nds = sel();
    expect(ungroupNodes(nds)).toBe(nds);
  });

  it("ungroups from a selected CHILD too - clicking a photo inside a group selects the photo", () => {
    const grouped = groupNodes([node("a", 100, 100, { selected: true }), node("b", 300, 200, { selected: true })]);
    const withChildSelected = grouped.map((n) => (n.id === "a" ? { ...n, selected: true } : { ...n, selected: false }));
    const freed = ungroupNodes(withChildSelected);
    expect(freed.some((n) => n.type === "container")).toBe(false);
    expect(freed.find((n) => n.id === "a").position).toEqual({ x: 100, y: 100 });
    expect(freed.find((n) => n.id === "a").parentId).toBeUndefined();
  });
});

describe("threadPairs / addThreads", () => {
  it("chain walks nearest-neighbour from the topmost node", () => {
    const sel = [node("far", 900, 300), node("top", 0, 0), node("mid", 120, 10)];
    expect(threadPairs(sel, "chain")).toEqual([["top", "mid"], ["mid", "far"]]);
  });

  it("fan wires the biggest node out to the rest", () => {
    const sel = [node("s1", 0, 0), node("hub", 0, 0, { style: { width: 400, height: 300 } }), node("s2", 0, 0)];
    expect(threadPairs(sel, "fan")).toEqual([["hub", "s1"], ["hub", "s2"]]);
  });

  it("returns nothing for fewer than 2 nodes", () => {
    expect(threadPairs([node("a", 0, 0)], "chain")).toEqual([]);
  });

  it("addThreads skips pairs already wired in either direction", () => {
    const eds = [{ id: "e1", source: "b", target: "a" }];
    const out = addThreads(eds, [["a", "b"], ["b", "c"]]);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ source: "b", target: "c" });
    expect(addThreads(eds, [["a", "b"]])).toBe(eds);
  });
});

describe("snapToConnected", () => {
  const edges = [{ id: "e", source: "a", target: "b" }];
  it("aligns centers with a connected node when within range", () => {
    const a = node("a", 0, 0);
    const b = node("b", 500, 12); // 12px off on Y - snaps; 500 on X - does not
    expect(snapToConnected(b, [a, b], edges)).toEqual({ x: 500, y: 0 });
  });

  it("returns null when nothing is connected or nothing is within range", () => {
    expect(snapToConnected(node("a", 0, 0), [node("a", 0, 0)], [])).toBeNull();
    expect(snapToConnected(node("b", 500, 500), [node("a", 0, 0), node("b", 500, 500)], edges)).toBeNull();
  });
});

describe("styleNodes / styleEdges", () => {
  it("locks and sends back per node data, leaving plain nodes untouched", () => {
    const plain = node("p", 0, 0);
    const out = styleNodes([plain, node("l", 0, 0, { data: { locked: true } }), node("b", 0, 0, { data: { back: true } })]);
    expect(out[0]).toBe(plain);
    expect(out[1].draggable).toBe(false);
    expect(out[2].zIndex).toBe(-1);
  });

  it("lights only the threads touching the selected node, keeps the rest solid", () => {
    const edges = [{ id: "e1", source: "a", target: "b" }, { id: "e2", source: "c", target: "d", data: { color: "#123456" } }];
    const [lit, idle] = styleEdges(edges, { kind: "image", id: "a" }, "#ff0000");
    expect(lit.animated).toBe(true);
    expect(lit.style.strokeWidth).toBe(4.6);
    expect(lit.style.stroke).toBe("#ff0000");
    expect(idle.animated).toBeUndefined();
    expect(idle.style.opacity).toBe(1);
    expect(idle.style.stroke).toBe("#123456");
    expect(idle.type).toBe("floating");
  });

  it("lights a thread when the thread itself is selected", () => {
    const [e] = styleEdges([{ id: "e1", source: "a", target: "b" }], { kind: "edge", id: "e1" }, "#f00");
    expect(e.style.strokeWidth).toBe(4.6);
  });
});

describe("sanitizeNodes keeps grouping and stacking", () => {
  it("groups on integer bounds - a fractional box gets re-measured and records a phantom undo entry", () => {
    const grouped = groupNodes([
      { id: "a", type: "clip", position: { x: 10.42, y: 20.77 }, style: { width: 100.3, height: 50.9 }, data: {}, selected: true },
      { id: "b", type: "clip", position: { x: 300.61, y: 20.15 }, style: { width: 100.2, height: 50.4 }, data: {}, selected: true },
    ]);
    const g = grouped.find((n) => n.type === "container");
    expect(Number.isInteger(g.position.x)).toBe(true);
    expect(Number.isInteger(g.position.y)).toBe(true);
    expect(Number.isInteger(g.style.width)).toBe(true);
    expect(Number.isInteger(g.style.height)).toBe(true);
  });

  it("round-trips parentId, relative position and zIndex through boardSnapshot", () => {
    const grouped = groupNodes([node("a", 100, 100, { selected: true, zIndex: 3 }), node("b", 300, 200, { selected: true })]);
    const back = JSON.parse(boardSnapshot({ title: "t", nodes: grouped, edges: [] })).nodes;
    const g = back.find((n) => n.type === "container");
    const a = back.find((n) => n.id === "a");
    expect(a.parentId).toBe(g.id);
    expect(a.position).toEqual({ x: 26, y: 26 });
    expect(a.zIndex).toBe(3);
    expect(g.zIndex).toBe(0);
    expect(back.find((n) => n.id === "b").parentId).toBe(g.id);
  });
});

describe("matchHeightHint", () => {
  const img = (id, x, y, w, h) => ({ id, type: "image", position: { x, y }, style: { width: w, height: h } });

  it("reports the nearest photo's height and top edge, scaling width by the dragged aspect ratio", () => {
    const dragged = img("a", 0, 40, 300, 200);
    const near = img("b", 340, 90, 450, 300);
    expect(matchHeightHint(dragged, [dragged, near])).toEqual({ w: 450, h: 300, y: 90 });
  });

  it("flags `same` when the heights already agree, so only the top edge lines up", () => {
    const dragged = img("a", 0, 40, 300, 200);
    const hint = matchHeightHint(dragged, [dragged, img("b", 340, 90, 260, 200)]);
    expect(hint).toEqual({ w: 300, h: 200, y: 90, same: true });
  });

  it("ignores photos beyond the radius and non-image nodes", () => {
    const dragged = img("a", 0, 0, 300, 200);
    expect(matchHeightHint(dragged, [dragged, img("far", 5000, 0, 400, 400)])).toBeNull();
    expect(matchHeightHint(dragged, [dragged, { ...img("n", 340, 0, 400, 400), type: "note" }])).toBeNull();
  });

  it("skips grouped children on both sides", () => {
    const dragged = { ...img("a", 0, 0, 300, 200), parentId: "g" };
    expect(matchHeightHint(dragged, [dragged, img("b", 340, 0, 400, 400)])).toBeNull();
    const free = img("a", 0, 0, 300, 200);
    expect(matchHeightHint(free, [free, { ...img("b", 340, 0, 400, 400), parentId: "g" }])).toBeNull();
  });
});

describe("CROSSHAIR_COLORS", () => {
  it("offers green and blue alongside the original four", () => {
    expect(CROSSHAIR_COLORS).toContain("#22c55e"); // green
    expect(CROSSHAIR_COLORS).toContain("#2f6fed"); // blue
    expect(CROSSHAIR_COLORS[0]).toBe("#e5231b");   // red stays the default
  });

  it("reuses the palette the pins and threads already use, not a third set", () => {
    for (const c of ["#22c55e", "#2f6fed"]) expect(THREAD_COLORS).toContain(c);
  });

  it("has no duplicates", () => {
    expect(new Set(CROSSHAIR_COLORS).size).toBe(CROSSHAIR_COLORS.length);
  });
});

describe('enlargePhotos', () => {
  const nds = [
    { id: 'a', type: 'image', position: { x: 0, y: 0 }, style: { width: 240, height: 150 } },
    { id: 'b', type: 'image', position: { x: 260, y: 10 }, style: { width: 200, height: 100 } },
    { id: 'n', type: 'note', position: { x: 520, y: 0 }, style: { width: 180 } },
  ]
  it('scales so the widest photo hits the target, keeping the layout shape', () => {
    const out = enlargePhotos(nds, 480)
    expect(out[0].style).toEqual({ width: 480, height: 300 })
    expect(out[1]).toMatchObject({ position: { x: 520, y: 20 }, style: { width: 400, height: 200 } })
    expect(out[2]).toMatchObject({ position: { x: 1040, y: 0 }, style: { width: 180 } })
  })
  it('never shrinks and leaves a board without photos alone', () => {
    expect(enlargePhotos(nds, 200)).toBe(nds)
    expect(enlargePhotos([nds[2]], 480)).toEqual([nds[2]])
  })
})
