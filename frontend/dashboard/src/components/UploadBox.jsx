import { useRef, useState } from "react";
import STRINGS from "../strings";
import Icon from "./Icon";

const T = STRINGS.documents;

// File picker and drop zone for a queue of PDFs. The file is not checked here: the server
// decides (type, size, content) and its own error text is shown.
export default function UploadBox({ uploading, onFiles }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const busy = uploading !== null;

  function onDrop(event) {
    event.preventDefault();
    setOver(false);
    if (busy) return;
    const files = event.dataTransfer?.files ?? [];
    if (files.length) onFiles(Array.from(files));
  }

  function onChange(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // so the same file can be chosen again
    if (!busy && files.length) onFiles(files);
  }

  return (
    <div
      className={`dropzone${over ? " dropzone--over" : ""}${busy ? " dropzone--busy" : ""}`}
      role="group"
      aria-label={T.uploadTitle}
      data-testid="dropzone"
      onDragOver={(e) => {
        e.preventDefault();
        if (!busy) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      aria-busy={busy}
    >
      <button
        type="button"
        className="btn btn--primary btn--small"
        disabled={busy}
        title={T.uploadHint}
        onClick={() => input.current?.click()}
      >
        <Icon name="upload" size={17} />
        {T.uploadTitle}
      </button>
      {busy ? (
        <span role="status">{T.uploading(uploading)}</span>
      ) : (
        <span className="muted small">{T.dropHere}</span>
      )}
      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="visually-hidden"
        aria-label={T.choose}
        tabIndex={-1}
        disabled={busy}
        onChange={onChange}
      />
    </div>
  );
}
