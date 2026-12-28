import { useState } from "react";
import { useLocation } from "react-router";
import PageTitle from "../components/PageTitle";
import { testAnswer } from "../playgroundApi";
import "./PlaygroundPage.css";

const LABELS = { normal: "Answer preview", inquiry: "Inquiry preview", handoff: "Handoff preview", error: "Test failed" };
const maxChars = 2000;

export default function PlaygroundPage() {
  const location = useLocation();
  const question = typeof location.state?.question === "string" ? location.state.question.slice(0, maxChars) : "";
  return <Playground key={location.key} initialQuestion={question} />;
}

function Playground({ initialQuestion }) {
  const [question, setQuestion] = useState(initialQuestion);
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [previous, setPrevious] = useState(null);
  async function run(event) {
    event.preventDefault();
    if (pending || !question.trim()) return;
    setPending(true);
    setPrevious(result && result.kind !== "error" && submitted === question.trim() ? result : null);
    setResult(null);
    setError("");
    setCopyStatus("");
    setSubmitted(question.trim());
    try {
      setResult(await testAnswer(question.trim()));
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(false);
    }
  }
  function clear() {
    setQuestion("");
    setPrevious(null);
    setResult(null);
    setError("");
    setCopyStatus("");
    setSubmitted("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.reply);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy unavailable. Select and copy the text manually.");
    }
  }
  return (
    <>
      <PageTitle>AI Playground</PageTitle>
      <div className="playground">
        <p className="playground-intro muted">Test your current support agent with a standalone question. No customer message, inquiry or handoff will be created. Model requests use your configured provider.</p>
        <section className="card playground-panel" aria-labelledby="pg-question">
          <h2 id="pg-question">Test a question</h2>
          <form onSubmit={run}>
            <div className="field">
              <label htmlFor="pg-input">Question</label>
              <textarea id="pg-input" value={question} onChange={(e) => setQuestion(e.target.value)} disabled={pending} maxLength={maxChars} rows={5} placeholder="Ask what a customer might ask…" />
            </div>
            <div className="playground-actions">
              <span className="muted">{question.length}/{maxChars}</span>
              <button type="button" className="btn" disabled={pending} onClick={clear}>Clear / new test</button>
              <button type="submit" className="btn btn--primary" disabled={pending || !question.trim()}>{pending ? "Testing…" : "Test answer"}</button>
            </div>
          </form>
        </section>
        <section className="card playground-panel" aria-labelledby="pg-result" aria-busy={pending}>
          <h2 id="pg-result">Result</h2>
          {pending && <p role="status">Testing the current agent…</p>}
          {error && <p role="alert" className="playground-error">{error}</p>}
          {!result && !pending && !error && <p className="muted">Submit a question to see the answer and the sources used.</p>}
          {result && (
            <>
              <div className="playground-meta">
                <strong role={result.kind === "error" ? "alert" : "status"} className={result.kind === "error" ? "playground-error" : ""}>{LABELS[result.kind]}</strong>
                <span className="muted">{result.latency_ms} ms</span>
              </div>
              <p className="muted">Test question: {submitted}</p>
              <p className="playground-reply">{result.reply}</p>
              {result.inquiry_topic && <p>Would raise an inquiry about: <strong>{result.inquiry_topic}</strong>. No inquiry was saved.</p>}
              {result.kind === "handoff" && <p>No live handoff was initiated.</p>}
              <div className="playground-actions">
                <span role="status">{copyStatus}</span>
                <button className="btn" type="button" onClick={copy}>Copy response</button>
              </div>
              {previous && result.kind !== "error" && (
                <details className="playground-source">
                  <summary>Compare with previous test of this question</summary>
                  <p className="muted">These are actual model runs, not a quality score. Differences may depend on the model and current knowledge.</p>
                  <p><strong>{LABELS[previous.kind]}</strong> · {previous.latency_ms} ms · {previous.sources.length} retrieved sources</p>
                  <p className="playground-reply">{previous.reply}</p>
                </details>
              )}
              <h3>Retrieved sources ({result.sources.length})</h3>
              {result.sources.length === 0 && <p className="muted">No retrieved sources were returned. The answer may use configured store facts.</p>}
              {result.sources.map((source, index) => (
                <details key={index} className="playground-source">
                  <summary>{source.name || "Untitled source"} · {source.kind}</summary>
                  {source.query && <p><strong>Search query:</strong> {source.query}</p>}
                  <p>{source.content}</p>
                  {source.score != null && <p className="muted">RRF score: {Number(source.score).toFixed(5)}</p>}
                  {source.similarity != null && <p className="muted">Cosine similarity: {Number(source.similarity).toFixed(4)}</p>}
                  {source.chunk_id != null && <p className="muted">Chunk ID: {source.chunk_id}</p>}
                </details>
              ))}
            </>
          )}
        </section>
      </div>
    </>
  );
}
