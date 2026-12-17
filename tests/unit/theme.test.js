// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTheme, THEMES } from "../../src/theme.js";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("THEMES", () => {
  it("has a dark and a light palette", () => {
    expect(THEMES.dark).toBeTruthy();
    expect(THEMES.light).toBeTruthy();
    expect(THEMES.dark.accent).toBeTruthy();
    expect(THEMES.light.accent).toBeTruthy();
  });
});

describe("useTheme", () => {
  it("starts white, toggling flips data-theme white <-> dark, and pick sets any theme", () => {
    localStorage.removeItem("forensic-theme");
    const { result } = renderHook(() => useTheme());
    const first = result.current.theme;
    expect(first).toBe("white");
    expect(document.documentElement.getAttribute("data-theme")).toBe(first);

    act(() => {
      result.current.toggle();
    });

    const second = result.current.theme;
    expect(second).not.toBe(first);
    expect(document.documentElement.getAttribute("data-theme")).toBe(second);
    expect(second).toBe("dark");
    expect(result.current.t).toBe(THEMES[second]);
    act(() => { result.current.toggle(); });
    expect(result.current.theme).toBe("white");
    act(() => { result.current.pick("light"); });
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
