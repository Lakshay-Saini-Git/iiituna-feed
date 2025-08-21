import React, { useRef, useState } from "react";

async function fetchJSON(url, opts) {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// Simple local classifier so we don't depend on AI or API keys
function buildDraftFromText(prompt = "") {
  const p = (prompt || "").trim();
  const lower = p.toLowerCase();

  const isEvent = /\b(event|meet|meeting|workshop|seminar|talk|session|webinar|orientation|hackathon|today|tomorrow|\b\d{1,2}\s*(am|pm)\b|\b\d{1,2}:\d{2}\b)\b/.test(
    lower
  );
  const isLostFound = /\b(lost|found|misplaced|wallet|id card|id-card|phone|bag|keys|earbuds|watch)\b/.test(
    lower
  );

  const type = isEvent ? "event" : isLostFound ? "lostfound" : "announcement";

  let lostFoundType = null;
  if (type === "lostfound") {
    if (/\bfound\b/.test(lower)) lostFoundType = "found";
    else lostFoundType = "lost";
  }

  let location = "";
  const locMatch = lower.match(/\b(at|in|near)\s+([a-z0-9 \-_/]+)/i);
  if (locMatch && locMatch[2]) {
    location = locMatch[2].split(/[.,;!?\n]/)[0].trim();
  }

  let title =
    p.split(/[.\n]/)[0].slice(0, 60) ||
    (type === "event"
      ? "New Event"
      : type === "lostfound"
      ? "Lost & Found"
      : "Announcement");

  return {
    type,
    title,
    description: p,
    eventDate: type === "event" ? null : null,
    location: type !== "announcement" ? location : null,
    lostFoundType: type === "lostfound" ? lostFoundType : null,
    item: type === "lostfound" ? "" : null,
    department: type === "announcement" ? "" : null,
    attachmentType: null,
  };
}

export default function Composer({ onPosted }) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);

  const [file, setFile] = useState(null);
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const fileInputRef = useRef(null);

  async function parseWithAI() {
    setBusy(true);
    try {
      const data = await fetchJSON("/api/ai/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text }),
      });
      setDraft(data.draft);
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile() {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", {
      method: "POST",
      body: fd,
      credentials: "include",
    });
    const data = await res.json();
    setAttachmentUrl(data.url);
  }

  function clearAttachment() {
    setAttachmentUrl("");
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function publish(d = draft) {
    if (!d) return;
    const body = { ...d };

    if (attachmentUrl) {
      if (d.type === "announcement") {
        body.attachmentUrl = attachmentUrl;
        body.attachmentType = attachmentUrl.endsWith(".pdf") ? "pdf" : "image";
      } else if (d.type === "lostfound" || d.type === "event") {
        body.imageUrl = attachmentUrl;
      }
    }

    const res = await fetchJSON("/api/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setText("");
    setDraft(null);
    clearAttachment();
    onPosted?.(res);
  }

  const isPdf = attachmentUrl?.toLowerCase().endsWith(".pdf");
  const hasAttachment = Boolean(attachmentUrl);

  return (
    <div className="rounded-3xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-neutral-900/60">
        <div className="flex items-center gap-2">
          <span className="text-xl">✍️</span>
          <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Create a post
          </h3>
        </div>
        <button
          className="text-xs px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 transition"
          onClick={() => {
            setText("");
            setDraft(null);
            clearAttachment();
          }}
        >
          Clear All
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        <textarea
          className="w-full rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-3 text-[15px] leading-relaxed placeholder:text-gray-400 focus:outline-none focus-visible:ring ring-blue-300/70"
          rows={3}
          placeholder='Share something… e.g., "Lost my black wallet near the library" or "Workshop on Docker tomorrow 5pm CSE Lab"'
          value={text}
          onChange={(e) => setText(e.target.value)}
        />

        {/* File picker row */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <button
            className="px-4 py-2 rounded-xl bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 transition focus:outline-none focus-visible:ring ring-gray-300/70"
            onClick={() => fileInputRef.current?.click()}
          >
            📎 Choose File
          </button>
          <button
            className="px-4 py-2 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 transition disabled:opacity-50 focus:outline-none focus-visible:ring ring-blue-300/70"
            disabled={!file}
            onClick={uploadFile}
            title="Upload selected file"
          >
            ⬆️ Upload
          </button>

          {/* Selected filename (before upload) */}
          {file && !hasAttachment && (
            <span className="text-sm text-gray-600 dark:text-gray-300">
              Selected: <b className="font-medium">{file.name}</b>
            </span>
          )}

          {/* Right side actions */}
          <div className="ml-auto flex gap-2">
            <button
              className="px-4 py-2 rounded-xl bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 transition"
              onClick={() => setDraft(null)}
              title="Reset the draft preview"
            >
              🔄 Reset
            </button>
            <button
              className="px-4 py-2 rounded-xl bg-black text-white font-medium hover:bg-gray-900 transition disabled:opacity-50 focus:outline-none focus-visible:ring ring-gray-300/70"
              onClick={parseWithAI}
              disabled={!text || busy}
              title="Generate a structured draft using AI (optional)"
            >
              {busy ? "⏳ Thinking…" : "🤖 AI Draft"}
            </button>
          </div>
        </div>

        {/* Attachment Preview */}
        {hasAttachment && (
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-neutral-800/50 p-4">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Attachment</strong>
              <button
                className="text-xs px-2 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800 transition"
                onClick={clearAttachment}
              >
                Remove
              </button>
            </div>
            {isPdf ? (
              <p className="text-sm mt-2">
                <a
                  href={attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 underline underline-offset-2 hover:opacity-80"
                >
                  View PDF in new tab
                </a>
              </p>
            ) : (
              <div className="mt-3 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900">
                <img
                  src={attachmentUrl}
                  alt="Attachment"
                  className="w-full max-h-64 object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* Draft Preview / Editor */}
        {draft && (
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-neutral-800/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide
                  bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                  {draft.type}
                </span>
                <strong className="text-base">{draft.title || "Preview"}</strong>
              </div>
              <span className="text-xs text-gray-500">
                Make edits before posting
              </span>
            </div>

            <label className="text-sm font-medium">Title</label>
            <input
              className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
              value={draft.title || ""}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />

            <label className="text-sm font-medium">Description</label>
            <textarea
              className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
              rows={2}
              value={draft.description || ""}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />

            {draft.type !== "announcement" && (
              <>
                <label className="text-sm font-medium">Location</label>
                <input
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
                  value={draft.location || ""}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              </>
            )}

            {draft.type === "event" && (
              <>
                <label className="text-sm font-medium">Event Date (ISO or human)</label>
                <input
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
                  value={draft.eventDate || ""}
                  onChange={(e) => setDraft({ ...draft, eventDate: e.target.value })}
                />
              </>
            )}

            {draft.type === "lostfound" && (
              <>
                <label className="text-sm font-medium">Lost/Found</label>
                <select
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
                  value={draft.lostFoundType || "lost"}
                  onChange={(e) =>
                    setDraft({ ...draft, lostFoundType: e.target.value })
                  }
                >
                  <option value="lost">Lost</option>
                  <option value="found">Found</option>
                </select>

                <label className="text-sm font-medium">Item</label>
                <input
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
                  value={draft.item || ""}
                  onChange={(e) => setDraft({ ...draft, item: e.target.value })}
                />
              </>
            )}

            {draft.type === "announcement" && (
              <>
                <label className="text-sm font-medium">Department</label>
                <input
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-neutral-900 p-2 focus:outline-none focus-visible:ring ring-blue-300/70"
                  value={draft.department || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, department: e.target.value })
                  }
                />
                <p className="text-xs text-gray-500">
                  Attach an image or PDF (optional) using the upload above.
                </p>
              </>
            )}

            <div className="flex justify-end">
              <button
                className="px-5 py-2 rounded-xl bg-green-600 text-white font-medium hover:bg-green-700 transition focus:outline-none focus-visible:ring ring-green-300/70"
                onClick={() => publish()}
              >
                ✅ Post
              </button>
            </div>
          </div>
        )}

        {/* Tip bar */}
        {!draft && (
          <div className="text-xs text-gray-500 dark:text-gray-400">
            Tip: Use <span className="font-mono px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-800">AI Draft</span> to auto-structure your text into an
            event / lost &amp; found / announcement.
          </div>
        )}
      </div>
    </div>
  );
}
