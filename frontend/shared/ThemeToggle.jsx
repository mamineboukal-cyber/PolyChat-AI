import { useEffect, useLayoutEffect, useState } from "react";
import Icon from "./Icon";

const KEY = "polychat-ai-theme";
const QUERY = "(prefers-color-scheme: dark)";
const valid = value => value === "light" || value === "dark";

function savedTheme() {
  try {
    const value = localStorage.getItem(KEY);
    return valid(value) ? value : null;
  } catch {
    return null;
  }
}

function systemTheme() {
  return window.matchMedia?.(QUERY)?.matches ? "dark" : "light";
}

// A local, explicit override wins over the device preference. If storage is
// unavailable, the current tab still works. All UI controls share these rules.
export default function ThemeToggle() {
  const [choice, setChoice] = useState(savedTheme);
  const [system, setSystem] = useState(systemTheme);
  const theme = choice ?? system;

  useEffect(() => {
    const media = window.matchMedia?.(QUERY);
    const update = () => setSystem(systemTheme());
    update();
    media?.addEventListener?.("change", update);
    const storageChanged = event => {
      if (event.key === KEY || event.key === null) setChoice(savedTheme());
    };
    window.addEventListener("storage", storageChanged);
    return () => {
      media?.removeEventListener?.("change", update);
      window.removeEventListener("storage", storageChanged);
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setChoice(next);
    try { localStorage.setItem(KEY, next); } catch { /* keep the in-memory choice */ }
  }

  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label={label} title={label}>
      <Icon name={theme === "dark" ? "sun" : "moon"} size={19} />
    </button>
  );
}
