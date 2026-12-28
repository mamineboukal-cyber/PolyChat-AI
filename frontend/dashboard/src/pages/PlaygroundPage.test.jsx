import { MemoryRouter } from "react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PlaygroundPage from "./PlaygroundPage";
import { testAnswer } from "../playgroundApi";

vi.mock("../playgroundApi", () => ({ testAnswer: vi.fn() }));
describe("AI Playground", () => {
  it("shows isolated inquiry preview and can clear it", async () => {
    testAnswer.mockResolvedValueOnce({ reply: "We will get back to you", kind: "inquiry", inquiry_topic: "shipping", latency_ms: 123, sources: [{kind:"document", name:"Policy", query:"shipping", content:"Delivery information"}] });
    render(<MemoryRouter><PlaygroundPage /></MemoryRouter>);
    expect(screen.getByRole("button", {name:"Test answer"})).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Question"), "Shipping?");
    await userEvent.click(screen.getByRole("button", {name:"Test answer"}));
    expect(await screen.findByText("Inquiry preview")).toBeInTheDocument();
    expect(testAnswer).toHaveBeenCalledWith("Shipping?");
    expect(screen.getByText("123 ms")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Policy · document"));
    expect(screen.getByText("Delivery information")).toBeVisible();
    await userEvent.click(screen.getByRole("button", {name:"Clear / new test"}));
    expect(screen.queryByText("Inquiry preview")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Question")).toHaveValue("");
  });
  it("compares actual repeated tests of the same question, without inventing a score", async () => {
    testAnswer.mockResolvedValueOnce({ reply: "I don't know", kind: "inquiry", latency_ms: 20, sources: [] });
    testAnswer.mockResolvedValueOnce({ reply: "Yes, delivery is available", kind: "normal", latency_ms: 30, sources: [{ name: "Delivery", kind: "document", content: "Available" }] });
    render(<MemoryRouter initialEntries={[{ pathname: "/playground", state: {question: "Delivery?"} }]}><PlaygroundPage /></MemoryRouter>);
    expect(screen.getByLabelText("Question")).toHaveValue("Delivery?");
    const before = testAnswer.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Test answer" }));
    expect(await screen.findByText("I don't know")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Test answer" }));
    expect(await screen.findByText("Yes, delivery is available")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Compare with previous test of this question"));
    expect(screen.getByText("I don't know")).toBeVisible();
    expect(screen.getByText(/not a quality score/)).toBeVisible();
    expect(testAnswer.mock.calls.slice(before)).toEqual([["Delivery?"], ["Delivery?"]]);
    await userEvent.click(screen.getByRole("button", {name: "Clear / new test"}));
    expect(screen.queryByText("I don't know")).not.toBeInTheDocument();
  });
  it("shows model error as a failed test", async () => {
    testAnswer.mockResolvedValueOnce({reply:"Try again", kind:"error", latency_ms:20, sources:[]});
    render(<MemoryRouter><PlaygroundPage /></MemoryRouter>);
    await userEvent.type(screen.getByLabelText("Question"), "Hello");
    await userEvent.click(screen.getByRole("button", {name:"Test answer"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Test failed");
  });
});
