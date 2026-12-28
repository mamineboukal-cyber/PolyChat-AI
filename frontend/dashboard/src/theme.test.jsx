import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "./test-utils";
import LoginPage from "./pages/LoginPage";

const KEY = "polychat-ai-theme";
const theme = () => document.documentElement.dataset.theme;
beforeEach(() => {
  localStorage.removeItem(KEY);
  document.documentElement.removeAttribute("data-theme");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ documents: [] }), { status: 200 })));
});
afterEach(() => {
  localStorage.removeItem(KEY);
  document.documentElement.removeAttribute("data-theme");
  vi.unstubAllGlobals();
});

describe("dashboard appearance", () => {
  it("switches modes and retains the choice across page navigation", async () => {
    renderRoute("/");
    await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(theme()).toBe("dark");
    await userEvent.click(screen.getByRole("link", { name: "Documents", exact: true }));
    expect(theme()).toBe("dark");
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  });
  it("honors a previous preference even before admin sign-in", async () => {
    localStorage.setItem(KEY, "dark");
    render(<LoginPage onSignedIn={() => {}} />);
    expect(theme()).toBe("dark");
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(localStorage.getItem(KEY)).toBe("light");
    expect(theme()).toBe("light");
  });
});
