// Invite-only comments for calumkessler.com.
// Everything under /api/ needs a personal invite token (Authorization: Bearer <token>).
// In local dev, `wrangler dev --assets .` serves the site itself; the Worker only sees /api/.

const EMOJI = ["👍", "❤️", "😂", "🤔", "😮", "👀"];
const SITE_ORIGINS = ["https://calumkessler.com", "https://www.calumkessler.com"];
const MAX_BODY = 10_000;
const MAX_AUDIO_SECONDS = 600;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
// Daily caps per person (Calum is exempt), counted over the last 24 hours.
const DAILY_COMMENTS = 100;
const DAILY_VOICE_NOTES = 30;
const POST_ID = /^[a-z0-9-]{1,64}$/;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });

    const cors = corsHeaders(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    let response;
    try {
      response = await route(request, env, ctx, url);
    } catch (error) {
      if (error instanceof HttpError) {
        response = json({ error: error.message }, error.status);
      } else {
        console.error(error);
        response = json({ error: "Server error" }, 500);
      }
    }
    for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
    return response;
  },
};

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed =
    SITE_ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function route(request, env, ctx, url) {
  // Short-term limits via Cloudflare's rate limiter: per IP for everything (also stops
  // anyone hammering the API with made-up invites), per person for writes.
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  if (!(await env.API_LIMIT.limit({ key: ip })).success) throw new HttpError(429, "Too many requests, wait a minute");
  if (url.pathname === "/api/join" && request.method === "POST") {
    if (!(await env.WRITE_LIMIT.limit({ key: `join:${ip}` })).success) throw new HttpError(429, "Too many tries, wait a minute");
    return json(await joinGroup(request, env), 201);
  }
  const me = await authenticate(request, env);
  if (request.method !== "GET" && !(await env.WRITE_LIMIT.limit({ key: String(me.id) })).success) {
    throw new HttpError(429, "You're going a bit fast, wait a minute");
  }
  const parts = url.pathname.split("/").filter(Boolean).slice(1); // drop "api"
  const method = request.method;

  if (parts[0] === "me" && parts.length === 1 && method === "GET") {
    return json({ id: me.id, name: me.name, isAdmin: !!me.is_admin });
  }
  if (parts[0] === "me" && parts.length === 1 && method === "PATCH") {
    const { name: raw } = await request.json();
    const name = String(raw ?? "").trim();
    if (!name || name.length > 60) throw new HttpError(400, "Names need 1 to 60 characters");
    await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, me.id).run();
    return json({ ok: true, name });
  }

  if (parts[0] === "posts" && parts.length === 3 && parts[2] === "comments") {
    const post = parts[1];
    if (!POST_ID.test(post)) throw new HttpError(400, "Bad post id");
    if (method === "GET") return json(await listComments(env, post, me));
    if (method === "POST") return json(await createComment(request, env, ctx, post, me), 201);
  }

  if (parts[0] === "comments" && /^\d+$/.test(parts[1] || "")) {
    const id = Number(parts[1]);
    const rest = parts.slice(2).join("/");
    if (rest === "" && method === "PATCH") return json(await editComment(request, env, id, me));
    if (rest === "" && method === "DELETE") return json(await deleteComment(env, id, me));
    if (rest === "public" && method === "POST") return json(await setPublic(request, env, id, me));
    if (rest === "history" && method === "GET") return json(await commentHistory(env, id, me));
    if (rest === "reactions" && method === "POST") return json(await toggleReaction(request, env, id, me));
    if (rest === "audio" && method === "GET") return audio(env, id, me);
  }

  throw new HttpError(404, "Not found");
}

// ---------- auth ----------

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length > 200) throw new HttpError(401, "Invite needed");
  const user = await env.DB.prepare("SELECT * FROM users WHERE token_hash = ? AND revoked = 0")
    .bind(await sha256Hex(token))
    .first();
  if (!user) throw new HttpError(401, "Invite not valid");
  return user;
}

// A group link lets several people in: each one picks a name and gets a personal token.
async function joinGroup(request, env) {
  const { token, name: raw } = await request.json();
  const name = String(raw ?? "").trim();
  if (!name || name.length > 60) throw new HttpError(400, "Names need 1 to 60 characters");
  if (typeof token !== "string" || token.length > 200) throw new HttpError(401, "Invite not valid");
  const group = await env.DB.prepare("SELECT * FROM groups WHERE token_hash = ? AND revoked = 0")
    .bind(await sha256Hex(token))
    .first();
  if (!group) throw new HttpError(401, "Invite not valid");
  const { members } = await env.DB.prepare("SELECT COUNT(*) AS members FROM users WHERE group_id = ?")
    .bind(group.id)
    .first();
  if (members >= group.max_members) throw new HttpError(403, "This invite is full");

  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const personal = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  await env.DB.prepare("INSERT INTO users (name, token_hash, group_id) VALUES (?, ?, ?)")
    .bind(name, await sha256Hex(personal), group.id)
    .run();
  return { token: personal };
}

// ---------- comments ----------

const isoTime = (sqliteTime) => (sqliteTime ? sqliteTime.replace(" ", "T") + "Z" : null);

// Which of a post's comments this person may see. Calum sees everything. Others see general
// comments, public highlight threads, their own comments, what those reply to, and all replies below them.
function visibleIds(comments, me) {
  if (me.is_admin) return new Set(comments.map((c) => c.id));
  const byId = new Map(comments.map((c) => [c.id, c]));
  const ids = new Set();
  for (const comment of comments) {
    const chain = []; // the comment itself, its parent, ..., the first comment of the thread
    for (let c = comment; c; c = byId.get(c.parent_id)) chain.push(c);
    const root = chain[chain.length - 1];
    if (!root.anchor || root.public || chain.some((c) => c.user_id === me.id)) ids.add(comment.id);
    if (comment.user_id === me.id) for (const c of chain) ids.add(c.id);
  }
  return ids;
}

// Comments this person may not see look the same as ones that don't exist.
async function getComment(env, id, me) {
  const comment = await env.DB.prepare("SELECT * FROM comments WHERE id = ?").bind(id).first();
  if (!comment) throw new HttpError(404, "Comment not found");
  if (!me.is_admin) {
    const { results } = await env.DB.prepare("SELECT id, parent_id, user_id, anchor, public FROM comments WHERE post = ?")
      .bind(comment.post)
      .all();
    if (!visibleIds(results, me).has(id)) throw new HttpError(404, "Comment not found");
  }
  return comment;
}

async function reactionsFor(env, where, binding, me) {
  const { results } = await env.DB.prepare(
    `SELECT r.comment_id, r.emoji, r.user_id, u.name
       FROM reactions r JOIN users u ON u.id = r.user_id JOIN comments c ON c.id = r.comment_id
      WHERE ${where} ORDER BY r.rowid`,
  )
    .bind(binding)
    .all();
  const byComment = new Map();
  for (const row of results) {
    const list = byComment.get(row.comment_id) || [];
    let entry = list.find((e) => e.emoji === row.emoji);
    if (!entry) list.push((entry = { emoji: row.emoji, count: 0, names: [], mine: false }));
    entry.count += 1;
    entry.names.push(row.name);
    if (row.user_id === me.id) entry.mine = true;
    byComment.set(row.comment_id, list);
  }
  return byComment;
}

async function listComments(env, post, me) {
  const { results } = await env.DB.prepare(
    `SELECT c.*, u.name, u.is_admin AS author_is_admin,
            (SELECT COUNT(*) FROM comment_edits e WHERE e.comment_id = c.id) AS edit_count
       FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.post = ? ORDER BY c.created_at, c.id`,
  )
    .bind(post)
    .all();
  const reactions = await reactionsFor(env, "c.post = ?", post, me);

  const ids = visibleIds(results, me);

  return results.filter((c) => ids.has(c.id)).map((c) => {
    const base = {
      id: c.id,
      parentId: c.parent_id,
      anchor: c.anchor ? JSON.parse(c.anchor) : null,
      createdAt: isoTime(c.created_at),
      deleted: !!c.deleted,
    };
    if (c.deleted) return { ...base, body: "", author: null, reactions: [] };
    return {
      ...base,
      body: c.body,
      author: { id: c.user_id, name: c.name, isAdmin: !!c.author_is_admin },
      mine: c.user_id === me.id,
      public: me.is_admin ? !!c.public : undefined, // only Calum sees the setting
      editedAt: isoTime(c.edited_at),
      editCount: c.edit_count,
      audio: c.audio_key ? { seconds: c.audio_seconds } : null,
      transcript: c.transcript,
      transcriptStatus: c.transcript_status,
      reactions: reactions.get(c.id) || [],
    };
  });
}

function cleanBody(value) {
  const body = String(value ?? "").trim();
  if (body.length > MAX_BODY) throw new HttpError(400, `Comment longer than ${MAX_BODY} characters`);
  return body;
}

function cleanAnchor(raw) {
  let anchor;
  try {
    anchor = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Bad anchor");
  }
  const str = (v, max) => typeof v === "string" && v.length <= max;
  if (!anchor || !str(anchor.quote, 2000) || !anchor.quote.trim() || !str(anchor.prefix, 64) ||
      !str(anchor.suffix, 64) || !Number.isInteger(anchor.start) || anchor.start < 0) {
    throw new HttpError(400, "Bad anchor");
  }
  return JSON.stringify({ quote: anchor.quote, prefix: anchor.prefix, suffix: anchor.suffix, start: anchor.start });
}

async function checkDailyCaps(env, me, withAudio) {
  if (me.is_admin) return;
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS comments, COUNT(audio_key) AS voice
       FROM comments WHERE user_id = ? AND created_at > datetime('now', '-1 day')`,
  )
    .bind(me.id)
    .first();
  if (row.comments >= DAILY_COMMENTS) throw new HttpError(429, `Daily limit of ${DAILY_COMMENTS} comments reached`);
  if (withAudio && row.voice >= DAILY_VOICE_NOTES) throw new HttpError(429, `Daily limit of ${DAILY_VOICE_NOTES} voice notes reached`);
}

async function createComment(request, env, ctx, post, me) {
  if (Number(request.headers.get("Content-Length")) > MAX_AUDIO_BYTES + 1024 * 1024) {
    throw new HttpError(413, "Voice note too large");
  }
  const form = await request.formData();
  const body = cleanBody(form.get("body"));

  let parentId = null;
  if (form.get("parentId")) {
    parentId = Number(form.get("parentId"));
    const parent = await getComment(env, parentId, me);
    if (parent.post !== post || parent.deleted) throw new HttpError(400, "Can't reply to that comment");
  }
  const anchor = !parentId && form.get("anchor") ? cleanAnchor(form.get("anchor")) : null;

  const file = form.get("audio");
  await checkDailyCaps(env, me, !!(file && typeof file === "object"));
  let audioKey = null, audioType = null, audioSeconds = null, audioBytes = null;
  if (file && typeof file === "object") {
    if (!file.type.startsWith("audio/")) throw new HttpError(400, "Not an audio file");
    if (file.size > MAX_AUDIO_BYTES) throw new HttpError(413, "Voice note too large");
    audioSeconds = Number(form.get("seconds"));
    if (!(audioSeconds > 0) || audioSeconds > MAX_AUDIO_SECONDS + 2) throw new HttpError(400, "Voice notes can be at most 10 minutes");
    audioBytes = await file.arrayBuffer();
    audioType = file.type;
    audioKey = `${post}/${crypto.randomUUID()}`;
    await env.AUDIO.put(audioKey, audioBytes); // KV; the type is kept in the comments table
  }
  if (!body && !audioKey) throw new HttpError(400, "Write something or record a voice note");

  const row = await env.DB.prepare(
    `INSERT INTO comments (post, parent_id, user_id, anchor, body, audio_key, audio_type, audio_seconds, transcript_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(post, parentId, me.id, anchor, body, audioKey, audioType, audioSeconds, audioKey ? "pending" : null)
    .first();

  if (audioKey) ctx.waitUntil(transcribe(env, row.id, audioBytes));
  return { id: row.id };
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function transcribe(env, id, audioBytes) {
  let text = null, status = "failed";
  try {
    if (!env.AI) throw new Error("No AI binding (transcription off)");
    const result = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: toBase64(audioBytes) });
    text = (result.text || "").trim();
    status = "done";
  } catch (error) {
    console.error("Transcription failed:", error.message);
  }
  await env.DB.prepare("UPDATE comments SET transcript = ?, transcript_status = ? WHERE id = ?")
    .bind(text, status, id)
    .run();
}

async function editComment(request, env, id, me) {
  const comment = await getComment(env, id, me);
  if (comment.deleted) throw new HttpError(404, "Comment not found");
  if (comment.user_id !== me.id) throw new HttpError(403, "You can only edit your own comments");
  const { body: raw } = await request.json();
  const body = cleanBody(raw);
  if (!body && !comment.audio_key) throw new HttpError(400, "A comment can't be empty");
  if (body !== comment.body) {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO comment_edits (comment_id, body) VALUES (?, ?)").bind(id, comment.body),
      env.DB.prepare("UPDATE comments SET body = ?, edited_at = datetime('now') WHERE id = ?").bind(body, id),
    ]);
  }
  return { ok: true };
}

async function deleteComment(env, id, me) {
  if (!me.is_admin) throw new HttpError(403, "Only Calum can delete comments");
  const comment = await getComment(env, id, me);
  if (comment.audio_key) await env.AUDIO.delete(comment.audio_key);
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE comments SET deleted = 1, body = '', audio_key = NULL, audio_type = NULL,
              audio_seconds = NULL, transcript = NULL, transcript_status = NULL WHERE id = ?`,
    ).bind(id),
    env.DB.prepare("DELETE FROM comment_edits WHERE comment_id = ?").bind(id),
    env.DB.prepare("DELETE FROM reactions WHERE comment_id = ?").bind(id),
  ]);
  return { ok: true };
}

async function commentHistory(env, id, me) {
  if (!me.is_admin) throw new HttpError(403, "Only Calum can see edit history");
  const comment = await getComment(env, id, me);
  const { results } = await env.DB.prepare(
    "SELECT body, replaced_at FROM comment_edits WHERE comment_id = ? ORDER BY id",
  )
    .bind(id)
    .all();
  return {
    versions: results.map((r) => ({ body: r.body, replacedAt: isoTime(r.replaced_at) })),
    current: comment.body,
  };
}

async function setPublic(request, env, id, me) {
  if (!me.is_admin) throw new HttpError(403, "Only Calum can make comments public");
  const { public: value } = await request.json();
  if (typeof value !== "boolean") throw new HttpError(400, "public must be true or false");
  const comment = await getComment(env, id, me);
  if (!comment.anchor) throw new HttpError(400, "Only comments on a passage can be public or private");
  await env.DB.prepare("UPDATE comments SET public = ? WHERE id = ?").bind(value ? 1 : 0, id).run();
  return { ok: true, public: value };
}

async function toggleReaction(request, env, id, me) {
  const { emoji } = await request.json();
  if (!EMOJI.includes(emoji)) throw new HttpError(400, "Unknown reaction");
  const comment = await getComment(env, id, me);
  if (comment.deleted) throw new HttpError(404, "Comment not found");
  const { meta } = await env.DB.prepare(
    "DELETE FROM reactions WHERE comment_id = ? AND user_id = ? AND emoji = ?",
  )
    .bind(id, me.id, emoji)
    .run();
  if (!meta.changes) {
    await env.DB.prepare("INSERT INTO reactions (comment_id, user_id, emoji) VALUES (?, ?, ?)")
      .bind(id, me.id, emoji)
      .run();
  }
  const reactions = await reactionsFor(env, "r.comment_id = ?", id, me);
  return { reactions: reactions.get(id) || [] };
}

async function audio(env, id, me) {
  const comment = await getComment(env, id, me);
  if (comment.deleted || !comment.audio_key) throw new HttpError(404, "No voice note");
  const stream = await env.AUDIO.get(comment.audio_key, "stream");
  if (!stream) throw new HttpError(404, "No voice note");
  return new Response(stream, {
    headers: {
      "Content-Type": comment.audio_type || "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
