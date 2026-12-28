import { beforeEach, describe, expect, it } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { json, renderRoute, server } from "../test-utils";

const settings = [
  { key: "store_name", value: "Example Shop", kind: "store", max_length: 60 },
  { key: "store_about", value: "Housewares", kind: "store", max_length: 600 },
  { key: "support_email", value: "help@example.com", kind: "store", max_length: 120 },
];
function setup(extra = {}) {
  return server({
    "GET /admin/settings": [json(200, { settings })],
    "GET /admin/catalog?search=&category=&stock=": [json(200, { products: [], categories: [] })],
    "GET /admin/documents": [json(200, { documents: [{ id: 1, name: "policy.md", chunks: 3 }] })],
    ...extra,
  });
}
beforeEach(() => localStorage.clear());
describe("store onboarding", () => {
  it("loads actual settings and only saves explicitly changed fields", async () => {
    const saved = settings.map((s) => s.key === "store_name" ? { ...s, value: "New Shop" } : s);
    const s = setup({ "PATCH /admin/settings": [json(200, { settings: saved })] });
    renderRoute("/onboarding");
    const name = await screen.findByLabelText("Store name");
    expect(name).toHaveValue("Example Shop");
    fireEvent.change(name, { target: { value: "New Shop" } });
    expect(s.count("PATCH /admin/settings")).toBe(0);
    await userEvent.click(screen.getByRole("button", { name: "Save store profile" }));
    expect(await screen.findByText("Store profile saved.")).toBeInTheDocument();
    expect(s.body("PATCH /admin/settings")).toEqual({ store_name: "New Shop" });
  });
  it("shows catalog empty status, real document count and isolated playground link", async () => {
    setup();
    renderRoute("/onboarding");
    await userEvent.click(screen.getByRole("button", { name: /2\. Catalog/ }));
    expect(await screen.findByText("No catalog products found.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage catalog" })).toHaveAttribute("href", "/catalog");
    await userEvent.click(screen.getByRole("button", { name: /3\. Knowledge/ }));
    expect(await screen.findByText("1 document · 3 chunks")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage documents" })).toHaveAttribute("href", "/documents");
    await userEvent.click(screen.getByRole("button", { name: /4\. Test/ }));
    expect(screen.getByRole("link", { name: "Open playground" })).toHaveAttribute("href", "/playground");
    expect(screen.getByText("Not verified by PolyChat")).toBeInTheDocument();
  });
  it("persists manual acknowledgement and step across remount without claiming verification", async () => {
    setup();
    const result = renderRoute("/onboarding");
    await userEvent.click(screen.getByRole("button", { name: /4\. Test/ }));
    await userEvent.click(screen.getByLabelText("I reviewed the test responses"));
    await userEvent.click(screen.getByRole("button", { name: "Next step" }));
    result.unmount();
    renderRoute("/onboarding");
    expect(screen.getByRole("button", { name: /5\. Integration/ })).toHaveAttribute("aria-current", "step");
    await userEvent.click(screen.getByRole("button", { name: /4\. Test/ }));
    expect(screen.getByLabelText("I reviewed the test responses")).toBeChecked();
    expect(screen.getByText("Not verified by PolyChat")).toBeInTheDocument();
  });
  it("does not confuse a failed catalog request with an empty catalog", async () => {
    setup({ "GET /admin/catalog?search=&category=&stock=": [
      json(500, { detail: "Unavailable" }),
      json(200, { products: [{ sku: "A" }], categories: [] }),
    ] });
    renderRoute("/onboarding");
    await userEvent.click(screen.getByRole("button", { name: /2\. Catalog/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load catalog");
    expect(screen.queryByText("No catalog products found.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("1 catalog product found.")).toBeInTheDocument();
  });
  it("requires a valid public chat origin, rejects unsafe text and generates the actual widget snippet", async () => {
    setup();
    renderRoute("/onboarding");
    await userEvent.click(screen.getByRole("button", { name: /5\. Integration/ }));
    const host = screen.getByLabelText("CHAT_HOST");
    fireEvent.change(host, { target: { value: "javascript:alert(1)" } });
    expect(screen.queryByLabelText("Embed snippet")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy snippet" })).toBeDisabled();
    fireEvent.change(host, { target: { value: "https://chat.example.com/" } });
    expect(screen.getByLabelText("Embed snippet")).toHaveValue('<script src="https://chat.example.com/widget.js" defer></script>');
  });
});
