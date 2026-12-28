import { render, screen, fireEvent } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import App from "./App";
test("switches to Arabic, retains merchant text, and persists selection", async () => {
  localStorage.removeItem("polychat-language");
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({store_name: "My Shop", welcome_message: "Custom welcome"}) })));
  const { container, unmount } = render(<App />);
  await screen.findByText("Custom welcome");
  fireEvent.change(screen.getByLabelText("Chat language"), { target: { value: "ar" } });
  expect(container.firstChild).toHaveAttribute("dir", "rtl");
  expect(screen.getByLabelText("رسالتك")).toBeInTheDocument();
  expect(screen.getByText("Custom welcome")).toBeInTheDocument();
  expect(localStorage.getItem("polychat-language")).toBe("ar");
  unmount();
  render(<App />);
  expect(screen.getByLabelText("رسالتك")).toBeInTheDocument();
  localStorage.removeItem("polychat-language");
});

test("localizes frontend controls in French and Moroccan Darija", async () => {
  localStorage.removeItem("polychat-language");
  vi.stubGlobal("fetch", vi.fn(async () => ({ok:true,json:async()=>({})})));
  const {container}=render(<App/>);
  fireEvent.change(screen.getByLabelText("Chat language"),{target:{value:"fr"}});
  expect(screen.getByRole("button",{name:"Livraison"})).toBeInTheDocument();
  expect(screen.getByLabelText("Votre message")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Langue du chat"),{target:{value:"darija"}});
  expect(container.firstChild).toHaveAttribute("lang","ar-MA");
  expect(container.firstChild).toHaveAttribute("dir","rtl");
  expect(screen.getByRole("button",{name:"صيفط"})).toBeInTheDocument();
  localStorage.removeItem("polychat-language");
});

test("uses merchant logo and sufficiently dark brand fill", async () => {
  localStorage.removeItem("polychat-language");
  vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:async()=>({
    store_name:"My Shop",logo_url:"https://example.com/logo.png",primary_color:"#ffffff"
  })})));
  const {container}=render(<App/>);
  expect(await screen.findByText("Welcome to My Shop")).toBeInTheDocument();
  expect(container.querySelector(".chat-header .avatar")).toHaveAttribute("src","https://example.com/logo.png");
  expect(container.querySelector(".card-chat").style.getPropertyValue("--merchant-primary")).not.toEqual("#ffffff");
});
