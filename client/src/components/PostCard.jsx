import React, { useEffect, useState } from "react";

async function fetchJSON(url, opts) {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

/* ---------- UI bits ---------- */

function Chip({ children, tone = "gray" }) {
  const tones = {
    gray: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
    indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function IconText({ label, children }) {
  return (
    <div className="inline-flex items-center gap-2 text-sm">
      <span className="opacity-70">{label}</span>
      <span className="font-medium">{children}</span>
    </div>
  );
}

/* ---------- Reactions ---------- */

function ReactionBar({ onReact }) {
  const emojis = ["👍", "❤️", "😂", "🎉", "😮"];
  return (
    <div className="flex gap-1.5">
      {emojis.map((e) => (
        <button
          key={e}
          className="px-2.5 py-1 rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 transition active:scale-[0.98] focus:outline-none focus-visible:ring ring-gray-300/60"
          onClick={() => onReact(e)}
          aria-label={`React ${e}`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

/* ---------- Comments ---------- */

function CommentBox({ postId, onAdded }) {
  const [text, setText] = useState("");
  const [warn, setWarn] = useState(null);
  const [rewritten, setRewritten] = useState("");

  async function onChange(e) {
    const v = e.target.value;
    setText(v);
    if (!v) {
      setWarn(null);
      setRewritten("");
      return;
    }
    const tox = await fetchJSON("/api/ai/toxicity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: v }),
    });
    if (tox.flagged) {
      setWarn("Heads up: that might come across harsh. Want a softer version?");
      const rw = await fetchJSON("/api/ai/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: v }),
      });
      setRewritten(rw.rewritten);
    } else {
      setWarn(null);
      setRewritten("");
    }
  }

  async function submit() {
    await fetchJSON("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId, content: text }),
    });
    setText("");
    setWarn(null);
    setRewritten("");
    onAdded?.();
  }

  return (
    <div className="space-y-2">
      <textarea
        className="w-full border rounded-2xl p-3 bg-white dark:bg-neutral-900 border-gray-200 dark:border-gray-800 focus:outline-none focus-visible:ring ring-gray-300/70"
        rows={2}
        placeholder='Write a comment… (Tip: type /meme your idea to post a meme)'
        value={text}
        onChange={onChange}
      />
      {warn && (
        <div className="text-sm p-3 bg-amber-50/70 border border-amber-200 dark:bg-amber-900/20 dark:border-amber-800 rounded-xl">
          <div className="mb-1">⚠️ {warn}</div>
          {rewritten && (
            <div className="mt-2">
              <div className="text-xs text-gray-600 dark:text-gray-300 mb-1">Suggestion</div>
              <div className="p-2 bg-white dark:bg-neutral-900 border border-gray-200 dark:border-gray-800 rounded-lg">
                {rewritten}
              </div>
              <button
                className="mt-2 px-3 py-1.5 rounded-lg bg-gray-900 text-white dark:bg-white dark:text-black hover:opacity-90 transition"
                onClick={() => setText(rewritten)}
              >
                Use Suggestion
              </button>
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end">
        <button
          className="px-3.5 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.99] transition focus:outline-none focus-visible:ring ring-blue-300/70"
          onClick={submit}
        >
          Comment
        </button>
      </div>
    </div>
  );
}

function CommentThread({ postId }) {
  const [items, setItems] = useState([]);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    fetchJSON(`/api/comments/post/${postId}`).then((d) => setItems(d.items));
  }, [postId, refresh]);

  const tree = buildTree(items);

  return (
    <div className="space-y-4">
      <CommentBox postId={postId} onAdded={() => setRefresh((x) => x + 1)} />
      <div className="space-y-3">
        {tree.map((node) => (
          <CommentNode
            key={node._id}
            node={node}
            level={0}
            onRefresh={() => setRefresh((x) => x + 1)}
          />
        ))}
      </div>
    </div>
  );
}

function buildTree(items) {
  const byId = new Map(items.map((i) => [i._id, { ...i, children: [] }]));
  const roots = [];
  for (const c of byId.values()) {
    if (c.parentId && byId.has(c.parentId)) byId.get(c.parentId).children.push(c);
    else roots.push(c);
  }
  return roots;
}

function CommentNode({ node, level, onRefresh }) {
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState("");

  async function react(emoji) {
    await fetchJSON(`/api/comments/${node._id}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    onRefresh();
  }

  async function submitReply() {
    await fetchJSON("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId: node.postId, parentId: node._id, content: text }),
    });
    setText("");
    setReplying(false);
    onRefresh();
  }

  return (
    <div className="relative">
      {level > 0 && (
        <div className="absolute left-2 top-0 bottom-0 w-px bg-gray-200 dark:bg-gray-800" aria-hidden />
      )}
      <div
        style={{ marginLeft: level * 16 }}
        className="border border-gray-200 dark:border-gray-800 rounded-2xl p-3 bg-white dark:bg-neutral-900 shadow-sm"
      >
        <div className="text-[13.5px] leading-relaxed text-gray-800 dark:text-gray-200">
          {node.content ||
            (node.memeUrl ? (
              <img
                src={node.memeUrl}
                className="rounded-lg shadow-sm max-h-72 object-contain"
                alt="meme"
              />
            ) : null)}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <ReactionBar onReact={react} />
          <button
            className="text-sm text-gray-600 dark:text-gray-300 px-2 py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition"
            onClick={() => setReplying((v) => !v)}
          >
            Reply
          </button>
        </div>
        {replying && (
          <div className="mt-2 space-y-2">
            <textarea
              className="w-full border rounded-xl p-2 bg-white dark:bg-neutral-900 border-gray-200 dark:border-gray-800 focus:outline-none focus-visible:ring ring-gray-300/60"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="flex justify-end">
              <button
                className="px-3 py-1.5 rounded-lg bg-gray-900 text-white dark:bg-white dark:text-black hover:opacity-90 transition"
                onClick={submitReply}
              >
                Send
              </button>
            </div>
          </div>
        )}
        {node.children?.length > 0 && (
          <div className="mt-2 space-y-2">
            {node.children.map((c) => (
              <CommentNode key={c._id} node={c} level={level + 1} onRefresh={onRefresh} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Post Card ---------- */

export default function PostCard({ post }) {
  const [reactions, setReactions] = useState(post.reactions || {});
  const [rsvp, setRsvp] = useState(post.rsvp || null);

  async function react(emoji) {
    const data = await fetchJSON(`/api/posts/${post._id}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    setReactions(Object.fromEntries(data.reactions));
  }

  async function rsvpAction(status) {
    const data = await fetchJSON(`/api/posts/${post._id}/rsvp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setRsvp(data.rsvp);
  }

  const tone =
    post.type === "event"
      ? "indigo"
      : post.type === "lostfound"
      ? "amber"
      : post.type === "announcement"
      ? "emerald"
      : "gray";

  return (
    <article className="group border border-gray-200 dark:border-gray-800 rounded-3xl p-5 bg-white dark:bg-neutral-900 shadow-sm hover:shadow-md transition">
      <div className="flex justify-between items-start gap-3">
        <h2 className="font-semibold text-lg text-gray-900 dark:text-gray-100 leading-snug">
          {post.title}
        </h2>
        <Chip tone={tone}>{post.type}</Chip>
      </div>

      {post.description && (
        <p className="mt-2 text-[15px] leading-relaxed text-gray-700 dark:text-gray-300">
          {post.description}
        </p>
      )}

      {/* Event */}
      {post.type === "event" && (
        <div className="mt-3 text-sm bg-gray-50 dark:bg-neutral-800/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-4">
            <IconText label="📅 When:">
              {post.eventDate ? new Date(post.eventDate).toLocaleString() : "TBD"}
            </IconText>
            <IconText label="📍 Where:">{post.location || "TBD"}</IconText>
          </div>
          {/* View image button if event has image */}
          {post.imageUrl && (
            <div className="mt-3">
              <button
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
                onClick={() => window.open(post.imageUrl, "_blank", "noreferrer")}
              >
                View Image
              </button>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 transition"
              onClick={() => rsvpAction("going")}
            >
              Going ({rsvp?.going || 0})
            </button>
            <button
              className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 transition"
              onClick={() => rsvpAction("interested")}
            >
              Interested ({rsvp?.interested || 0})
            </button>
            <button
              className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 transition"
              onClick={() => rsvpAction("notGoing")}
            >
              Not Going ({rsvp?.notGoing || 0})
            </button>
          </div>
        </div>
      )}

      {/* Lost & Found */}
      {post.type === "lostfound" && (
        <div className="mt-3 text-sm bg-gray-50 dark:bg-neutral-800/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-3">
          <div className="grid sm:grid-cols-3 gap-2">
            <IconText label="🧩 Status:">{post.lostFoundType || "-"}</IconText>
            <IconText label="🎒 Item:">{post.item || "-"}</IconText>
            <IconText label="📍 Location:">
              {post.lfLocation || post.location || "-"}
            </IconText>
          </div>
          {post.imageUrl && (
            <div className="mt-3">
              <button
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
                onClick={() => window.open(post.imageUrl, "_blank", "noreferrer")}
              >
                View Image
              </button>
            </div>
          )}
        </div>
      )}

      {/* Announcement */}
      {post.type === "announcement" && (
        <div className="mt-3 text-sm bg-gray-50 dark:bg-neutral-800/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-3">
          <IconText label="🏛️ Department:">{post.department || "-"}</IconText>
          {post.attachmentUrl && (
            <div className="mt-2">
              <button
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
                onClick={() => window.open(post.attachmentUrl, "_blank", "noreferrer")}
              >
                {post.attachmentType === "pdf" ? "View PDF" : "View Image"}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        <ReactionBar onReact={react} />
        <div className="text-xs text-gray-500 dark:text-gray-400">
          {Object.entries(reactions).map(([k, v]) => (
            <span key={k} className="mr-2 inline-flex items-center gap-1">
              <span>{k}</span>
              <span className="font-medium">{v}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-800">
        <CommentThread postId={post._id} />
      </div>
    </article>
  );
}
