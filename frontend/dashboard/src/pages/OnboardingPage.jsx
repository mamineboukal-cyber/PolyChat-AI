import { useEffect, useRef, useState } from "react";
import { Link, useBlocker } from "react-router";
import { getSettings, updateSettings, listDocuments } from "../api";
import { listProducts } from "../catalogApi";
import STRINGS from "../strings";
import useRequest from "../useRequest";
import PageTitle from "../components/PageTitle";
import Notice from "../components/Notice";
import ConfirmDialog from "../components/ConfirmDialog";
import RequestStatus from "../components/RequestStatus";
import { SETTING_FIELDS } from "../settingsFields";
import "./OnboardingPage.css";

const STORAGE_KEY = "polychat-merchant-onboarding-v1";
const STEPS = ["Store profile", "Catalog", "Knowledge", "Test", "Integration"];

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      step: Number.isInteger(saved?.step) && saved.step >= 0 && saved.step < STEPS.length ? saved.step : 0,
      tested: saved?.tested === true,
      integrated: saved?.integrated === true,
      host: typeof saved?.host === "string" ? saved.host : (import.meta.env.VITE_CHAT_HOST ?? ""),
    };
  } catch {
    return { step: 0, tested: false, integrated: false, host: import.meta.env.VITE_CHAT_HOST ?? "" };
  }
}

// Support a deployment origin or a local development chat server. Never use the
// dashboard's own URL as a fallback or allow input to introduce markup.
function widgetUrl(value) {
  try {
    const url = new URL(value.trim());
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (/["'<>\s]/.test(value.trim())) return null;
    return `${url.origin}/widget.js`;
  } catch {
    return null;
  }
}

function requestStatus({ loading, error, data }, ready) {
  if (loading) return "Checking…";
  if (error || data === null) return "Unavailable";
  return ready ? "Present" : "Needs setup";
}

export default function OnboardingPage() {
  const [progress, setProgress] = useState(loadProgress);
  const [storageError, setStorageError] = useState(false);
  const settings = useRequest(getSettings, []);
  const catalog = useRequest(listProducts, []);
  const documents = useRequest(listDocuments, []);
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const heading = useRef(null);
  const initial = useRef(true);
  const [copyStatus, setCopyStatus] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [progress]);

  useEffect(() => {
    if (!settings.data) return;
    const profile = settings.data.filter((s) => s.kind === "store");
    setSaved(profile);
    setDraft(Object.fromEntries(profile.map(({ key, value }) => [key, value])));
  }, [settings.data]);

  useEffect(() => {
    if (initial.current) initial.current = false;
    else heading.current?.focus();
  }, [progress.step]);

  const profileReady = Boolean(saved?.length && saved.every((s) => s.value.trim()));
  const catalogCount = Array.isArray(catalog.data) ? catalog.data.length : catalog.data?.products?.length;
  const docCount = documents.data?.length;
  const chunks = documents.data?.reduce((total, doc) => total + doc.chunks, 0);
  const states = [
    requestStatus(settings, profileReady),
    requestStatus(catalog, catalogCount > 0),
    requestStatus(documents, chunks > 0),
    progress.tested ? "Acknowledged" : "Review pending",
    progress.integrated ? "Acknowledged" : "Review pending",
  ];
  const changed = saved?.filter((s) => draft[s.key] !== s.value) ?? [];
  const dirty = changed.length > 0;
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const snippetUrl = widgetUrl(progress.host);
  const snippet = snippetUrl ? `<script src="${snippetUrl}" defer></script>` : "";

  function setStep(step) {
    setProgress((p) => ({ ...p, step }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (busy.current || !changed.length) return;
    busy.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const result = await updateSettings(Object.fromEntries(changed.map((s) => [s.key, draft[s.key]])));
      const profile = result.filter((s) => s.kind === "store");
      setSaved(profile);
      setDraft(Object.fromEntries(profile.map(({ key, value }) => [key, value])));
      setNotice({ kind: "success", text: "Store profile saved." });
    } catch (error) {
      setNotice({ kind: "error", text: `Profile not saved: ${error.message}` });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function copySnippet() {
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyStatus("Snippet copied.");
    } catch {
      setCopyStatus("Could not copy automatically. Select the snippet and copy it manually.");
    }
  }

  return (
    <>
      <PageTitle>Store onboarding</PageTitle>
      <p className="muted">Set up your assistant, review it with isolated test questions, and install the widget. Presence checks reflect the server's data, not answer quality or a verified live deployment.</p>
      <div className="onboarding-layout">
        <nav className="card onboarding-steps" aria-label="Setup steps">
          <h2 className="card__title">Setup checklist</h2>
          <ol>
            {STEPS.map((step, i) => (
              <li key={step}>
                <button type="button" className="btn onboarding-step" aria-current={progress.step === i ? "step" : undefined}
                  onClick={() => setStep(i)}>
                  <span>{i + 1}. {step}</span>
                  <small>{states[i]}</small>
                </button>
              </li>
            ))}
          </ol>
          <p className="muted">Your current step and two manual acknowledgements are saved on this browser only.</p>
          {storageError && <Notice kind="error">Browser storage is unavailable. This checklist cannot resume after closing the page.</Notice>}
        </nav>
        <section className="card onboarding-panel" aria-labelledby="onboarding-title">
          <p className="muted">Step {progress.step + 1} of {STEPS.length}</p>
          <h2 id="onboarding-title" className="card__title" ref={heading} tabIndex={-1}>{STEPS[progress.step]}</h2>
          {progress.step === 0 && <>
            <p>Give the assistant the store facts it needs. Changes update the existing store settings only after saving.</p>
            <RequestStatus request={settings} loadingText="Loading store profile…" errorText={(e) => `Could not load store profile: ${e}`} />
            {saved?.length > 0 && <form onSubmit={saveProfile} className="onboarding-fields">
              {saved.map((s) => {
                const Input = SETTING_FIELDS[s.key]?.multiline ? "textarea" : "input";
                return <div key={s.key}>
                  <label className="field__label" htmlFor={`onboard-${s.key}`}>{STRINGS.settings.labels[s.key] ?? s.key}</label>
                  <Input id={`onboard-${s.key}`} value={draft[s.key] ?? ""} dir="auto" disabled={saving}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, [s.key]: e.target.value }));
                      setNotice(null);
                    }} rows={Input === "textarea" ? 3 : undefined} />
                  <small className="muted">{STRINGS.settings.help[s.key]}</small>
                </div>;
              })}
              {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
              <div><button type="submit" className="btn btn--primary" disabled={saving || !changed.length}>{saving ? "Saving…" : "Save store profile"}</button></div>
              {!!changed.length && <p className="muted">Unsaved edits. Save before leaving onboarding.</p>}
            </form>}
            {saved?.length === 0 && <Notice kind="info">No store profile settings were returned by the server.</Notice>}
            <Link className="link" to="/settings">Open all settings and chat preview</Link>
          </>}
          {progress.step === 1 && <>
            <p>Add your products, prices and availability in the catalog. Review the data before testing.</p>
            <RequestStatus request={catalog} loadingText="Loading catalog…" errorText={(e) => `Could not load catalog: ${e}`} />
            {!catalog.loading && !catalog.error && catalogCount !== undefined && <p role="status">{catalogCount === 0 ? "No catalog products found." : `${catalogCount} catalog product${catalogCount === 1 ? "" : "s"} found.`}</p>}
            <Link className="btn btn--primary" to="/catalog">Manage catalog</Link>
          </>}
          {progress.step === 2 && <>
            <p>Upload store policies, delivery details, FAQs and other source documents. Check that useful knowledge was indexed.</p>
            <RequestStatus request={documents} loadingText="Loading knowledge documents…" errorText={(e) => `Could not load documents: ${e}`} />
            {!documents.loading && !documents.error && docCount !== undefined && <p role="status">{docCount} document{docCount === 1 ? "" : "s"} · {chunks} chunk{chunks === 1 ? "" : "s"}</p>}
            <Link className="btn btn--primary" to="/documents">Manage documents</Link>
          </>}
          {progress.step === 3 && <>
            <p>Try questions about products, returns and delivery using the isolated playground. Also try an unfamiliar question and inspect its handoff behavior.</p>
            <Link className="btn btn--primary" to="/playground">Open playground</Link>
            <label className="onboarding-check"><input type="checkbox" checked={progress.tested}
              onChange={(e) => setProgress((p) => ({ ...p, tested: e.target.checked }))} /> I reviewed the test responses</label>
            <p className="muted">Not verified by PolyChat</p>
          </>}
          {progress.step === 4 && <>
            <p>Use the public origin serving the customer chat app, not your dashboard address. For local testing with Docker, use http://localhost:8080; for the chat development server, use http://localhost:5173.</p>
            <div className="onboarding-fields">
              <div>
                <label className="field__label" htmlFor="onboarding-host">CHAT_HOST</label>
                <input id="onboarding-host" type="url" placeholder="https://chat.example.com" value={progress.host}
                  aria-describedby="onboarding-url-help" onChange={(e) => {
                    setProgress((p) => ({ ...p, host: e.target.value, integrated: false }));
                    setCopyStatus("");
                  }} />
                <small id="onboarding-url-help" className="muted">Use an HTTPS origin with no path, query or fragment (HTTP is allowed for local development).</small>
              </div>
              {snippet && <div>
                <label className="field__label" htmlFor="onboarding-snippet">Embed snippet</label>
                <textarea readOnly id="onboarding-snippet" rows={3} value={snippet} />
              </div>}
              <div><button className="btn" type="button" disabled={!snippet} onClick={copySnippet}>Copy snippet</button></div>
              {copyStatus && <p role="status">{copyStatus}</p>}
            </div>
            <p>Paste the snippet before the closing body tag of your storefront. Deploy it using your usual website workflow, then open the storefront and check the chat button and panel on desktop and mobile.</p>
            <label className="onboarding-check"><input type="checkbox" checked={progress.integrated} disabled={!snippet}
              onChange={(e) => setProgress((p) => ({ ...p, integrated: e.target.checked }))} /> I reviewed the widget installation</label>
            <p className="muted">Not verified by PolyChat. The configured address is not probed from this page.</p>
          </>}
          <div className="onboarding-actions">
            <button type="button" className="btn" disabled={progress.step === 0} onClick={() => setStep(progress.step - 1)}>Previous step</button>
            {progress.step < STEPS.length - 1 && <button type="button" className="btn btn--primary" onClick={() => setStep(progress.step + 1)}>Next step</button>}
            {progress.step === STEPS.length - 1 && <Link className="btn" to="/">Return to dashboard</Link>}
          </div>
        </section>
      </div>
      {blocker.state === "blocked" && <ConfirmDialog title="Leave without saving the store profile?"
        confirmLabel="Leave" cancelLabel="Stay" onConfirm={() => blocker.proceed()} onCancel={() => blocker.reset()}>
        <p>Your unsaved profile edits will be lost.</p>
      </ConfirmDialog>}
    </>
  );
}
