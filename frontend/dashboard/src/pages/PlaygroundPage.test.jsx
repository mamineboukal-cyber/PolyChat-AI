import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PlaygroundPage from "./PlaygroundPage";
import { testAnswer } from "../playgroundApi";

vi.mock("../playgroundApi", () => ({ testAnswer: vi.fn() }));
describe("AI Playground", () => {
  it("shows isolated inquiry preview and can clear it", async () => {
    testAnswer.mockResolvedValueOnce({ reply: "We will get back to you", kind: "inquiry", inquiry_topic: "shipping", latency_ms: 123, sources: [{kind:"document", name:"Policy", query:"shipping", content:"Delivery information"}] });
    render(<PlaygroundPage />);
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
  it("shows model error as a failed test", async () => {
    testAnswer.mockResolvedValueOnce({reply:"Try again", kind:"error", latency_ms:20, sources:[]});
    render(<PlaygroundPage />);
    await userEvent.type(screen.getByLabelText("Question"), "Hello");
    await userEvent.click(screen.getByRole("button", {name:"Test answer"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Test failed");
  });
});
