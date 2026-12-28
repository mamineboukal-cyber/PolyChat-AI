import { it, expect } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { json, renderRoute, server } from "../test-utils";

const row = { id: 70, visitor_id: null, mode: "waiting_human", priority: "urgent", ticket_status: "open",
  messages: [{ id: 1, role: "user", text: "Return policy?", created_at: "2026-12-01T09:00:00Z" }], inquiries: [] };

it("changes ticket workflow explicitly and inserts a draft without sending", async () => {
  const api = server({
    "GET /admin/conversations?limit=20&offset=0": [json(200, { total: 1, conversations: [row] })],
    "GET /admin/conversations/70": [json(200, row)],
    "PATCH /admin/conversations/70/workflow": [json(200, { id: 70, ticket_status: "pending", priority: "urgent", resolved_at: null })],
    "POST /admin/conversations/70/draft": [json(200, { kind: "normal", reply: "Review the store policy.", question_id: 1, sources: [] })],
  });
  renderRoute("/conversations/70");
  await userEvent.selectOptions(await screen.findByLabelText("Ticket status"), "pending");
  expect(api.body("PATCH /admin/conversations/70/workflow")).toEqual({ ticket_status: "pending" });
  await userEvent.click(screen.getByRole("button", { name: "Context" }));
  const context = screen.getByRole("dialog", { name: "Conversation context" });
  expect(within(context).getByText("Return policy?")).toBeVisible();
  await userEvent.click(within(context).getByRole("button", { name: "Generate draft" }));
  await userEvent.click(await within(context).findByRole("button", { name: "Use in reply" }));
  await userEvent.click(await screen.findByRole("button", { name: "Insert draft" }));
  expect(screen.getByPlaceholderText("Reply as the support team")).toHaveValue("Review the store policy.");
  expect(api.count("POST /admin/conversations/70/messages")).toBe(0);
});

it("filters on ticket metadata independently of bot mode", async () => {
  const api = server({
    "GET /admin/conversations?limit=20&offset=0": [json(200, { total: 1, conversations: [row] })],
    "GET /admin/conversations?limit=20&offset=0&priority=urgent": [json(200, { total: 1, conversations: [row] })],
  });
  renderRoute("/conversations");
  await screen.findByText("Urgent");
  await userEvent.click(screen.getByText("Ticket filters & sorting"));
  await userEvent.selectOptions(screen.getByLabelText("Filter priority"), "urgent");
  expect(api.count("GET /admin/conversations?limit=20&offset=0&priority=urgent")).toBeGreaterThan(0);
});

it("labels an actual handoff as an acknowledgment template and does not send it", async () => {
  const api = server({
    "GET /admin/conversations?limit=20&offset=0": [json(200, { total: 1, conversations: [row] })],
    "GET /admin/conversations/70": [json(200, row)],
    "POST /admin/conversations/70/draft": [json(200, { kind: "handoff", template: true, reply: "Thank you for your concern.", question_id: 1, sources: [] })],
  });
  renderRoute("/conversations/70");
  await userEvent.click(await screen.findByRole("button", { name: "Context" }));
  const context = screen.getByRole("dialog", { name: "Conversation context" });
  await userEvent.click(within(context).getByRole("button", { name: "Generate draft" }));
  expect(await within(context).findByText("Acknowledgment template")).toBeVisible();
  await userEvent.click(within(context).getByRole("button", { name: "Use in reply" }));
  await userEvent.click(await screen.findByRole("button", { name: "Insert draft" }));
  expect(screen.getByPlaceholderText("Reply as the support team")).toHaveValue("Thank you for your concern.");
  expect(api.count("POST /admin/conversations/70/messages")).toBe(0);
});

it("does not allow an acknowledgment for a stale customer question", async () => {
  server({
    "GET /admin/conversations?limit=20&offset=0": [json(200, { total: 1, conversations: [row] })],
    "GET /admin/conversations/70": [json(200, row)],
    "POST /admin/conversations/70/draft": [json(200, { kind: "handoff", template: true, reply: "Thank you.", question_id: 0, sources: [] })],
  });
  renderRoute("/conversations/70");
  await userEvent.click(await screen.findByRole("button", { name: "Context" }));
  const context = screen.getByRole("dialog", { name: "Conversation context" });
  await userEvent.click(within(context).getByRole("button", { name: "Generate draft" }));
  expect(await within(context).findByText("A new customer message arrived. Generate a new draft.")).toBeVisible();
  expect(within(context).queryByRole("button", { name: "Use in reply" })).not.toBeInTheDocument();
});
