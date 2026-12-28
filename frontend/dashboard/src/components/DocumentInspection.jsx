import { useEffect, useState } from "react";
import { listChunks, listVersions, restoreVersion } from "../documentApi";
import ConfirmDialog from "./ConfirmDialog";
import Notice from "./Notice";

export default function DocumentInspection({document, onClose, onRestored}) {
  const [chunks, setChunks] = useState(null);
  const [versions, setVersions] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [chunkError, setChunkError] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const [restoreError, setRestoreError] = useState(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    let live = true;
    setChunks(null); setChunkError(null);
    listChunks(document.id, {search: filter, offset}).then(data => { if (live) setChunks(data); })
      .catch(e => { if (live) setChunkError(e.message); });
    return () => { live = false; };
  }, [document.id, filter, offset, reload]);
  useEffect(() => {
    let live = true;
    setVersions(null); setHistoryError(null);
    listVersions(document.id).then(data => { if (live) setVersions(data); })
      .catch(e => { if (live) setHistoryError(e.message); });
    return () => { live = false; };
  }, [document.id, reload]);
  async function restore() {
    setBusy(true); setRestoreError(null);
    try {
      const data = await restoreVersion(document.id, pending.id);
      if (data.status !== "restored") throw new Error("Restore not confirmed by server.");
      setPending(null); setOffset(0); setReload(n => n+1);
      setNotice(`Restored revision. ${data.chunks} chunks rebuilt.`); onRestored();
    } catch (e) { setRestoreError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="card document-inspect" aria-label={`Inspect ${document.name}`}>
    <div className="card__head"><h2 className="card__title">{document.name}: document details</h2><button className="btn btn--small" disabled={busy} onClick={onClose}>Close details</button></div>
    {notice && <Notice kind="success">{notice}</Notice>}
    <h3>Source chunks</h3><p className="muted small">Text currently indexed for retrieval. Vector values are not displayed.</p>
    <form className="document-chunk-search" onSubmit={e => { e.preventDefault(); setOffset(0); setFilter(search); }}>
      <label>Search text <input value={search} maxLength={200} onChange={e=>setSearch(e.target.value)}/></label><button className="btn" type="submit">Search</button>
    </form>
    {chunkError ? <Notice kind="error">{chunkError}</Notice> : chunks === null ? <p role="status">Loading chunks…</p> : <>
      <p className="muted">{chunks.total} matching chunks</p>
      {!chunks.chunks.length && <p>No matching chunks.</p>}
      {chunks.chunks.map(c => <article className="doc-text" key={c.id}><strong>Chunk {c.chunk_index == null ? c.id : c.chunk_index+1}</strong><pre>{c.content}</pre>{c.truncated && <small>Text truncated for preview.</small>}</article>)}
      <div className="document-pagination"><button className="btn btn--small" disabled={!offset} onClick={()=>setOffset(o=>Math.max(0,o-20))}>Previous</button><button className="btn btn--small" disabled={offset+20 >= chunks.total || offset+20 > 100000} onClick={()=>setOffset(o=>o+20)}>Next</button></div>
    </>}
    <h3>Version history</h3><p className="muted small">Up to 20 prior versions of the database content are retained. Older versions are removed automatically. Restoring re-indexes the selected text and keeps the current version in history; the processed PDF on disk stays unchanged.</p>
    {historyError ? <Notice kind="error">{historyError}</Notice> : versions === null ? <p role="status">Loading history…</p> : versions.versions.length === 0 ? <p>No previous versions yet.</p> :
      versions.versions.map(v => <article key={v.id} className="doc-text"><strong>{v.title} ({v.origin})</strong><p className="muted small">Archived {new Date(v.archived_at).toLocaleString()}</p><pre>{v.preview}</pre>{v.truncated && <p className="muted small">Excerpt only; the complete archived text will be restored.</p>}<button className="btn btn--small" disabled={busy} onClick={()=>{setPending(v);setRestoreError(null);}}>Restore revision {v.id}</button></article>)}
    {pending && <ConfirmDialog title="Restore this revision?" confirmLabel="Restore revision" cancelLabel="Cancel" busy={busy} confirmTone="primary" onCancel={()=>setPending(null)} onConfirm={restore}>
      <p>The archived text becomes the active indexed document. The current revision will be preserved in history and startup seed refreshes will not replace this restored text. The original processed PDF is unchanged.</p>
      {restoreError && <Notice kind="error">{restoreError}</Notice>}
    </ConfirmDialog>}
  </section>;
}
