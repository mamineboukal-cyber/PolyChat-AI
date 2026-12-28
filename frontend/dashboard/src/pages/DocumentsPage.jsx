import { useCallback, useEffect, useRef, useState } from "react";
import STRINGS from "../strings";
import { deleteDocument, listDocuments, uploadDocument } from "../api";
import PageTitle from "../components/PageTitle";
import UploadBox from "../components/UploadBox";
import DocumentsTable from "../components/DocumentsTable";
import ConfirmDialog from "../components/ConfirmDialog";
import Notice from "../components/Notice";
import DocumentInspection from "../components/DocumentInspection";
import "./DocumentsPage.css";

const T = STRINGS.documents;

const UPLOAD_NOTICE = {
  created: (r) => ({ kind: "success", text: T.uploadCreated(r.filename, r.chunks) }),
  updated: (r) => ({ kind: "success", text: T.uploadUpdated(r.filename, r.chunks) }),
  skipped: (r) => ({ kind: "info", text: T.uploadSkipped(r.filename) }),
};

export default function DocumentsPage() {
  const [documents, setDocuments] = useState(null); // null until the first list arrives
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [uploading, setUploading] = useState(null); // file name while uploading
  const [queue, setQueue] = useState([]);
  const uploadLock = useRef(false);
  const [inspecting, setInspecting] = useState(null);
  const [notice, setNotice] = useState(null); // {kind, text}: last upload or delete result
  const [pendingDelete, setPendingDelete] = useState(null); // the document in the dialog
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const latest = useRef(0); // only the newest list request may update the table

  const load = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    setLoadError(null);
    try {
      const docs = await listDocuments();
      if (id === latest.current) setDocuments(docs);
    } catch (error) {
      if (id === latest.current) setLoadError(error.message);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(files) {
    if (uploadLock.current || !files.length) return;
    uploadLock.current = true;
    const batch = files.length > 1;
    setQueue(batch ? files.map(file => ({ name: file.name, status: "Queued" })) : []);
    setNotice(null);
    try {
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        setUploading(file.name);
        if (batch) setQueue(q => q.map((item, i) => i === index ? { ...item, status: "Uploading" } : item));
        try {
          const result = await uploadDocument(file);
          const message = UPLOAD_NOTICE[result.status](result);
          if (batch) setQueue(q => q.map((item, i) => i === index ? { ...item, status: result.status, message: message.text } : item));
          else setNotice(message);
        } catch (error) {
          const ingested = error.message.includes("the document was ingested (");
          const message = ingested ? `${file.name}: ${error.message}` : T.uploadError(file.name, error.message);
          if (batch) setQueue(q => q.map((item, i) => i === index ? { ...item, status: ingested ? "Ingested; file save failed" : "Failed", message } : item));
          else setNotice({ kind: "error", text: message });
        }
      }
    } finally {
      setUploading(null);
      uploadLock.current = false;
      load();
    }
  }

  async function confirmDelete() {
    const doc = pendingDelete;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteDocument(doc.id);
      setPendingDelete(null);
      setNotice({ kind: "success", text: T.deleted(doc.name) });
    } catch (error) {
      setDeleteError(T.deleteError(error.message));
    } finally {
      setDeleting(false);
    }
    load();
  }

  const cancelDelete = useCallback(() => {
    setPendingDelete(null);
    setDeleteError(null);
  }, []);

  return (
    <>
      <PageTitle>{STRINGS.nav.documents}</PageTitle>
      <section className="card library-section" aria-labelledby="documents-title" aria-busy={loading}>
        <div className="card__head">
          <h2 className="card__title" id="documents-title">{T.tableLabel}</h2>
          {documents && <span className="muted">{T.count(documents.length)}</span>}
        </div>

        <UploadBox
          uploading={uploading}
          onFiles={upload}
        />
        <p className="muted small">Choose several PDFs to upload in order. A matching document name updates its content; the latest 20 prior revisions are retained.</p>
        {queue.length > 0 && <div className="document-queue" aria-live="polite"><strong>Upload progress: {queue.filter(item => !["Queued", "Uploading"].includes(item.status)).length} / {queue.length} finished</strong><ul>{queue.map((item, index) => <li key={index}><span>{item.name}: {item.status}</span>{item.message && <small>{item.message}</small>}</li>)}</ul></div>}
        {notice && (
          <Notice kind={notice.kind} onDismiss={() => setNotice(null)}>
            {notice.text}
          </Notice>
        )}

        {loading && documents === null && <p className="muted" role="status">{T.loading}</p>}
        {loadError && (
          <Notice kind="error">
            {T.loadError(loadError)}{" "}
            <button type="button" className="btn btn--small" onClick={load}>{T.retry}</button>
          </Notice>
        )}
        {documents && (
          <DocumentsTable documents={documents} onDelete={setPendingDelete} onInspect={setInspecting} disabled={uploading !== null} />
        )}
      </section>

      {inspecting && <DocumentInspection key={inspecting.id} document={inspecting} onClose={() => setInspecting(null)} onRestored={load} />}
      {pendingDelete && (
        <ConfirmDialog
          title={T.confirmTitle}
          confirmLabel={deleting ? T.deleting : T.confirmDelete}
          cancelLabel={T.cancel}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        >
          <p>{T.confirmText(pendingDelete.name)}</p>
          <p className="muted">{T.confirmKeepsFile} Its version history is also deleted. A bundled seed document may reappear at the next startup.</p>
          {deleteError && <Notice kind="error">{deleteError}</Notice>}
        </ConfirmDialog>
      )}
    </>
  );
}
