import { Link } from "react-router";

// Router state keeps customer questions out of shareable URLs and storage. The
// destination never runs a test until the operator explicitly submits it.
export default function TestAnswerLink({ question, children = "Test answer" }) {
  if (typeof question !== "string" || !question.trim()) return null;
  return (
    <Link className="btn btn--small" to="/playground" state={{ question }}>
      {children}
    </Link>
  );
}

export function inquiryTestQuestion(question) {
  return question.inquiries?.flatMap((inquiry) => inquiry.messages ?? [])
    .find((message) => message.role === "user" && message.triggered_inquiry && message.text?.trim())
    ?.text || question.topic;
}
