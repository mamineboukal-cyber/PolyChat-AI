import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

const KEY = "polychat-ai-theme";
const theme = () => document.documentElement.dataset.theme;
beforeEach(() => {
  localStorage.removeItem(KEY);
  document.documentElement.removeAttribute("data-theme");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })));
});
afterEach(() => {
  localStorage.removeItem(KEY);
  document.documentElement.removeAttribute("data-theme");
  vi.unstubAllGlobals();
});

describe("chat appearance", () => {
  it("toggles dark mode and restores a chosen theme after a reload", async () => {
    const { unmount } = render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(theme()).toBe("dark");
    expect(localStorage.getItem(KEY)).toBe("dark");
    unmount();
    render(<App />);
    expect(theme()).toBe("dark");
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(theme()).toBe("light");
    expect(localStorage.getItem(KEY)).toBe("light");
  });

  it("follows the device preference until a manual choice is made", async () => {
    const media = new EventTarget();
    media.matches = true;
    vi.stubGlobal("matchMedia", () => media);
    render(<App />);
    expect(theme()).toBe("dark");
    act(() => { media.matches = false; media.dispatchEvent(new Event("change")); });
    expect(theme()).toBe("light");
    await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    act(() => { media.matches = true; media.dispatchEvent(new Event("change")); });
    act(() => { media.matches = false; media.dispatchEvent(new Event("change")); });
    expect(theme()).toBe("dark");
  });

  it("keeps the page usable if local storage refuses writes", async () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    try {
      render(<App />);
      await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
      expect(theme()).toBe("dark");
      expect(screen.getByRole("textbox")).toBeVisible();
    } finally { spy.mockRestore(); }
  });
});
