// Invite-only comments. Does nothing for visitors without an invite.
// Personal invite links look like https://calumkessler.com/?invite=<token>. Group links
// (?join=<token>) ask for a name once and then get a personal token from the backend.
// The token is kept in localStorage and sent with every request (comments/worker.js).
(() => {
  "use strict";

  const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
  const API = LOCAL ? "" : "https://comments.calumkessler.com";
  const EMOJI = ["👍", "❤️", "😂", "🤔", "😮", "👀"];
  const MAX_SECONDS = 600;
  const TOKEN_KEY = "ck-invite";
  const JOIN_KEY = "ck-join";
  const WIDE = window.matchMedia("(min-width: 1250px)");

  const store = {
    get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { localStorage.setItem(key, value); } catch {} },
    del: (key) => { try { localStorage.removeItem(key); } catch {} },
  };

  // Take invite tokens out of the URL so they aren't shared by accident.
  const params = new URLSearchParams(location.search);
  if (params.has("invite") || params.has("join")) {
    if (params.has("invite")) store.set(TOKEN_KEY, params.get("invite"));
    else if (!store.get(TOKEN_KEY)) store.set(JOIN_KEY, params.get("join"));
    params.delete("invite");
    params.delete("join");
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? `?${query}` : "") + location.hash);
  }
  let token = store.get(TOKEN_KEY);
  const joinToken = token ? null : store.get(JOIN_KEY);
  if (!token && !joinToken) return;

  // ---------- helpers ----------

  async function api(path, { method = "GET", form, json } = {}) {
    const headers = { Authorization: `Bearer ${token}` };
    let body = form;
    if (json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(json);
    }
    const response = await fetch(API + path, { method, headers, body });
    if (response.status === 401) store.del(TOKEN_KEY);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children.flat().filter((child) => child != null && child !== false));
    return node;
  }

  const formatDate = (iso) =>
    new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const formatSeconds = (seconds) => {
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const STOP_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" stroke="none"></rect></svg>';
  const MIC_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5"></rect><path d="M3 7.5a5 5 0 0 0 10 0M8 12.5V15"></path></svg>';

  // ---------- markdown ----------
  // A small Markdown subset, built as DOM nodes (never innerHTML), so comments can't inject HTML.
  // Blocks: paragraphs, ``` code, # headings, > quotes, - / 1. lists. Inline: **bold**, *italic*,
  // ~~strike~~, `code`, [text](url), bare URLs. Only http(s) and mailto links are made clickable.
  const INLINE = /\\([\\`*_~\[\]()#>-])|`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|\*(?!\s)(.+?)\*|(?<![\w])_(?!\s)(.+?)_(?![\w])|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|(https?:\/\/(?:[^\s<()]|\([^\s<()]*\))*(?:[^\s<.,;:!?()'"]|\([^\s<()]*\)))/g;

  function safeHref(url) {
    try {
      const u = new URL(url, location.href);
      return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : null;
    } catch { return null; }
  }

  function mdLink(children, url) {
    const href = safeHref(url);
    if (!href) return children;
    return el("a", { href, target: "_blank", rel: "noopener noreferrer nofollow", class: "link-external" }, ...children);
  }

  // Inside a link's text, links are not parsed again (no nested links).
  function mdInline(text, links = true) {
    const out = [];
    let last = 0;
    for (const m of text.matchAll(INLINE)) {
      if (m.index > last) out.push(text.slice(last, m.index));
      last = m.index + m[0].length;
      const [, esc, code, b1, b2, strike, i1, i2, label, url, bare] = m;
      if (esc) out.push(esc);
      else if (code) out.push(el("code", { text: code }));
      else if (b1 || b2) out.push(el("strong", {}, ...mdInline(b1 || b2, links)));
      else if (strike) out.push(el("del", {}, ...mdInline(strike, links)));
      else if (i1 || i2) out.push(el("em", {}, ...mdInline(i1 || i2, links)));
      else if (!links) out.push(m[0]);
      else if (label) out.push(mdLink(mdInline(label, false), url));
      else if (bare) out.push(mdLink([bare], bare));
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  // Lines of one paragraph keep their line breaks, as in a plain-text comment.
  const mdLines = (lines) => lines.flatMap((line, i) => (i ? [el("br"), ...mdInline(line)] : mdInline(line)));

  function markdown(source) {
    const lines = source.replace(/\r\n?/g, "\n").split("\n");
    const blocks = [];
    let i = 0;
    const isList = (line) => /^\s*([-*+]|\d+[.)])\s+/.test(line);
    const isSpecial = (line) => /^\s*(```|#{1,6}\s|>|$)/.test(line) || isList(line);
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      if (/^\s*```/.test(line)) {
        const code = [];
        for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
        i++;
        blocks.push(el("pre", {}, el("code", { text: code.join("\n") })));
      } else if (/^\s*#{1,6}\s/.test(line)) {
        blocks.push(el("p", { class: "ck-md-heading" }, ...mdInline(line.replace(/^\s*#+\s+/, ""))));
        i++;
      } else if (/^\s*>/.test(line)) {
        const quote = [];
        for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ""));
        blocks.push(el("blockquote", {}, ...markdown(quote.join("\n"))));
      } else if (isList(line)) {
        const ordered = /^\s*\d/.test(line);
        const items = [];
        for (; i < lines.length && (isList(lines[i]) || (/^\s+\S/.test(lines[i]) && items.length)); i++) {
          if (isList(lines[i])) items.push([lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, "")]);
          else items[items.length - 1].push(lines[i].trim());
        }
        const start = ordered ? parseInt(line, 10) : null;
        blocks.push(el(ordered ? "ol" : "ul", { start: start && start !== 1 ? start : null },
          items.map((item) => el("li", {}, ...mdLines(item)))));
      } else {
        const para = [];
        for (; i < lines.length && (para.length === 0 || !isSpecial(lines[i])); i++) para.push(lines[i]);
        blocks.push(el("p", {}, ...mdLines(para)));
      }
    }
    return blocks;
  }

  // ---------- text anchoring ----------

  // All text of a post (excluding the comment UI), with each text node's offset.
  function textIndex(root) {
    const nodes = [];
    let text = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.parentElement.closest(".ck-ui, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode()) {
      nodes.push({ node: walker.currentNode, start: text.length });
      text += walker.currentNode.data;
    }
    return { nodes, text };
  }

  function rangeOffsets(range, index) {
    let start = null, end = null;
    for (const entry of index.nodes) {
      const length = entry.node.length;
      if (start === null) {
        if (entry.node === range.startContainer) start = entry.start + range.startOffset;
        else if (range.comparePoint(entry.node, 0) >= 0) start = entry.start;
      }
      if (entry.node === range.endContainer) end = entry.start + range.endOffset;
      else if (range.comparePoint(entry.node, length) === 0) end = entry.start + length;
    }
    if (start === null || end === null || end <= start) return null;
    while (start < end && /\s/.test(index.text[start])) start++;
    while (end > start && /\s/.test(index.text[end - 1])) end--;
    return end > start ? { start, end } : null;
  }

  function makeAnchor(range, post) {
    const index = textIndex(post);
    const offsets = rangeOffsets(range, index);
    if (!offsets) return null;
    const { start, end } = offsets;
    return {
      quote: index.text.slice(start, end),
      prefix: index.text.slice(Math.max(0, start - 32), start),
      suffix: index.text.slice(end, end + 32),
      start,
    };
  }

  // Find where an anchor's quote is now, preferring matching context and the old position.
  function locate(anchor, text) {
    let best = null, bestScore = -Infinity;
    for (let at = text.indexOf(anchor.quote); at !== -1; at = text.indexOf(anchor.quote, at + 1)) {
      const end = at + anchor.quote.length;
      const score =
        (text.slice(at - anchor.prefix.length, at) === anchor.prefix ? 2 : 0) +
        (text.slice(end, end + anchor.suffix.length) === anchor.suffix ? 2 : 0) -
        Math.abs(at - anchor.start) / 1e6;
      if (score > bestScore) [best, bestScore] = [{ start: at, end }, score];
    }
    return best;
  }

  function highlight(post, start, end, id, extraClass = "") {
    const { nodes } = textIndex(post);
    for (const entry of nodes) {
      const nodeEnd = entry.start + entry.node.length;
      if (nodeEnd <= start || entry.start >= end) continue;
      const from = Math.max(start, entry.start) - entry.start;
      const to = Math.min(end, nodeEnd) - entry.start;
      if (!entry.node.data.slice(from, to).trim()) continue;
      let node = entry.node;
      if (to < node.length) node.splitText(to);
      if (from > 0) node = node.splitText(from);
      const mark = el("mark", { class: `ck-hl ${extraClass}`.trim(), "data-ck": id });
      node.replaceWith(mark);
      mark.append(node);
    }
  }

  function unhighlight(post, selector = "mark.ck-hl") {
    for (const mark of post.querySelectorAll(selector)) mark.replaceWith(...mark.childNodes);
    post.normalize();
  }

  // ---------- voice recording ----------

  function recorder(onDone, onTick) {
    let mediaRecorder, stream, timer, startedAt;
    return {
      async start() {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
        mediaRecorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {});
        const chunks = [];
        mediaRecorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        mediaRecorder.onstop = () => {
          clearInterval(timer);
          stream.getTracks().forEach((track) => track.stop());
          const seconds = Math.min(MAX_SECONDS, (Date.now() - startedAt) / 1000);
          const blobType = (mediaRecorder.mimeType || "audio/webm").split(";")[0];
          onDone({ blob: new Blob(chunks, { type: blobType }), seconds });
        };
        mediaRecorder.start(1000);
        startedAt = Date.now();
        timer = setInterval(() => {
          const seconds = (Date.now() - startedAt) / 1000;
          onTick(seconds);
          if (seconds >= MAX_SECONDS) this.stop();
        }, 250);
      },
      stop() {
        if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
      },
    };
  }

  // Text box + voice note button, used everywhere a comment is written.
  function composer({ placeholder, submitLabel = "Comment", initial = "", allowAudio = true, onSubmit, onCancel }) {
    let voice = null;
    const textarea = el("textarea", { class: "ck-input", rows: 1, placeholder, title: "Markdown works · Cmd/Ctrl+Enter to send" });
    textarea.value = initial;
    const grow = () => {
      textarea.style.height = "auto";
      textarea.style.height = `${textarea.scrollHeight}px`;
    };
    textarea.addEventListener("input", grow);

    const error = el("div", { class: "ck-error" });
    const status = el("div", { class: "ck-voice-status" });
    const submit = el("button", { class: "ck-btn ck-primary", type: "button", text: submitLabel });
    const micButton = allowAudio
      ? el("button", { class: "ck-btn ck-mic", type: "button" })
      : null;
    const showMic = (isRecording) => {
      if (!micButton) return;
      micButton.innerHTML = isRecording ? STOP_ICON : MIC_ICON;
      micButton.title = isRecording ? "Stop recording" : "Record a voice note (max 10 min)";
      micButton.setAttribute("aria-label", micButton.title);
      micButton.classList.toggle("ck-recording", isRecording);
    };
    showMic(false);

    const rec = recorder(
      (result) => {
        showMic(false);
        if (discardRecording) return (discardRecording = false);
        voice = result;
        micButton.hidden = true;
        const audio = el("audio", { controls: true, src: URL.createObjectURL(result.blob) });
        const remove = el("button", {
          class: "ck-btn ck-quiet", type: "button", text: "Remove",
          onclick: () => { voice = null; status.replaceChildren(); micButton.hidden = false; },
        });
        status.replaceChildren(audio, remove);
      },
      (seconds) => {
        status.replaceChildren(el("span", { class: "ck-rec-dot" }), ` Recording ${formatSeconds(seconds)} / 10:00`);
      },
    );

    let recording = false, discardRecording = false;
    const reset = () => {
      if (recording) {
        discardRecording = true;
        recording = false;
        rec.stop();
      }
      voice = null;
      textarea.value = "";
      status.replaceChildren();
      error.textContent = "";
      if (micButton) micButton.hidden = false;
      grow();
    };
    const cancel = () => {
      reset();
      onCancel();
    };
    micButton?.addEventListener("click", async () => {
      error.textContent = "";
      if (recording) {
        recording = false;
        rec.stop();
        return;
      }
      try {
        await rec.start();
        recording = true;
        showMic(true);
      } catch {
        error.textContent = "Couldn't access the microphone.";
      }
    });

    submit.addEventListener("click", async () => {
      if (recording) return (error.textContent = "Stop the recording first.");
      const body = textarea.value.trim();
      if (!body && !voice) return textarea.focus();
      submit.disabled = true;
      error.textContent = "";
      try {
        await onSubmit({ body, voice });
      } catch (e) {
        error.textContent = e.message;
        submit.disabled = false;
      }
    });

    const node = el(
      "div",
      { class: "ck-composer" },
      textarea,
      status,
      el(
        "div",
        { class: "ck-toolbar" },
        micButton,
        el("span", { class: "ck-spacer" }),
        onCancel && el("button", { class: "ck-btn ck-quiet", type: "button", text: "Cancel", onclick: (e) => { e.stopPropagation(); cancel(); } }),
        submit,
      ),
      error,
    );
    // Esc leaves the box: cancels it if it can be cancelled, otherwise just unfocuses it.
    // Cmd+Enter (Mac) or Ctrl+Enter submits.
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.isComposing) {
        event.preventDefault();
        if (!submit.disabled) submit.click();
        return;
      }
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (onCancel) cancel();
      else textarea.blur();
    });
    requestAnimationFrame(grow);
    return { node, reset, focus: () => textarea.focus() };
  }

  function commentForm({ body, voice, parentId, anchor }) {
    const form = new FormData();
    form.append("body", body);
    if (parentId) form.append("parentId", parentId);
    if (anchor) form.append("anchor", JSON.stringify(anchor));
    if (voice) {
      const extension = voice.blob.type.includes("mp4") ? "m4a" : "webm";
      form.append("audio", voice.blob, `voice.${extension}`);
      form.append("seconds", voice.seconds.toFixed(1));
    }
    return form;
  }

  // ---------- one post's comments ----------

  let me = null;
  const views = new Map();

  function createView(post) {
    post.classList.add("ck-post");
    const rail = el("aside", { class: "ck-ui ck-rail", "aria-label": "Comments on the text" });
    const list = el("div", { class: "ck-tree" });
    const view = { post, rail, list, comments: [], activeId: null, draft: null, pollTimer: null };

    // The general comment box at the bottom; replaced by a fresh one after posting.
    const submitGeneral = async (input) => {
      await api(`/api/posts/${post.id}/comments`, { method: "POST", form: commentForm(input) });
      const fresh = makeGeneral();
      view.generalComposer.node.replaceWith(fresh.node);
      view.generalComposer = fresh;
      await load(view);
    };
    const makeGeneral = () =>
      composer({ placeholder: "Leave a comment or your general impression…", onSubmit: submitGeneral });
    view.generalComposer = makeGeneral();

    const section = el(
      "section",
      { class: "ck-ui ck-section" },
      el("div", { class: "ck-section-title", text: "Comments" }),
      identityLine(),
      view.generalComposer.node,
      list,
    );
    post.append(rail, section);

    post.addEventListener("click", (event) => {
      const mark = event.target.closest("mark.ck-hl");
      if (mark && mark.dataset.ck !== "draft") setActive(view, Number(mark.dataset.ck));
    });
    // Re-place the cards whenever the post or any card changes size (e.g. a reply box closes).
    view.resizer = new ResizeObserver(() => layoutRail(view));
    view.resizer.observe(post);
    return view;
  }

  // "Commenting as <name>": click the name to change it.
  function identityLine() {
    const line = el("div", { class: "ck-identity" }, "Commenting as ");
    const show = () => {
      const button = el("button", {
        class: "ck-name-btn", type: "button", text: me.name, title: "Change your name",
        onclick: () => {
          const input = el("input", { class: "ck-name-input", maxlength: 60, "aria-label": "Your name" });
          input.value = me.name;
          let done = false;
          const finish = async (save) => {
            if (done) return;
            done = true;
            const name = input.value.trim();
            if (save && name && name !== me.name) {
              try {
                await api("/api/me", { method: "PATCH", json: { name } });
                me.name = name;
                for (const view of views.values()) load(view);
              } catch (e) {
                console.warn("Comments:", e.message);
              }
            }
            refresh();
          };
          input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") finish(true);
            if (event.key === "Escape") {
              event.stopPropagation();
              finish(false);
            }
          });
          input.addEventListener("blur", () => finish(true));
          button.replaceWith(input);
          input.focus();
          input.select();
        },
      });
      return button;
    };
    const refresh = () => {
      for (const node of document.querySelectorAll(".ck-identity")) {
        node.replaceChildren("Commenting as ", show());
      }
    };
    line.append(show());
    return line;
  }

  async function load(view) {
    view.comments = await api(`/api/posts/${view.post.id}/comments`);
    render(view);
    clearTimeout(view.pollTimer);
    if (view.comments.some((c) => c.transcriptStatus === "pending")) {
      view.pollTimer = setTimeout(() => pollTranscripts(view), 4000);
    }
  }

  // Fill in transcripts as they finish, without re-rendering (keeps half-written replies).
  async function pollTranscripts(view) {
    const fresh = await api(`/api/posts/${view.post.id}/comments`).catch(() => null);
    if (!fresh) return;
    for (const comment of fresh) {
      const old = view.comments.find((c) => c.id === comment.id);
      if (old && old.transcriptStatus === "pending" && comment.transcriptStatus !== "pending") {
        Object.assign(old, comment);
        for (const slot of document.querySelectorAll(`[data-transcript-for="${comment.id}"]`)) {
          slot.replaceWith(transcriptNode(comment));
        }
      }
    }
    if (view.comments.some((c) => c.transcriptStatus === "pending")) {
      view.pollTimer = setTimeout(() => pollTranscripts(view), 4000);
    }
  }

  function childrenMap(comments) {
    const map = new Map();
    for (const c of comments) {
      if (!map.has(c.parentId)) map.set(c.parentId, []);
      map.get(c.parentId).push(c);
    }
    return map;
  }

  // A deleted comment is only shown (as "[deleted]") if replies hang off it.
  const visible = (comment, children) =>
    !comment.deleted || (children.get(comment.id) || []).some((child) => visible(child, children));

  function render(view) {
    const children = childrenMap(view.comments);
    const roots = (children.get(null) || []).filter((c) => visible(c, children));

    // Bottom section: general comments as a nested tree.
    view.list.replaceChildren(
      ...roots.filter((c) => !c.anchor).map((c) => treeNode(view, c, children, 0)),
    );

    // Side rail: comments on selected text.
    unhighlight(view.post);
    const text = textIndex(view.post).text;
    const cards = [];
    for (const root of roots.filter((c) => c.anchor)) {
      const at = locate(root.anchor, text);
      if (at) highlight(view.post, at.start, at.end, root.id);
      cards.push(threadCard(view, root, children, !at));
    }
    if (view.draft) {
      const at = locate(view.draft.anchor, textIndex(view.post).text);
      if (at) highlight(view.post, at.start, at.end, "draft", "ck-pending");
      cards.push(view.draft.card);
    }
    view.rail.replaceChildren(...cards);
    view.resizer.disconnect();
    view.resizer.observe(view.post);
    for (const card of cards) view.resizer.observe(card);
    setActive(view, view.activeId, { open: false });
  }

  function treeNode(view, comment, children, depth) {
    const node = commentNode(view, comment, { reply: true });
    node.classList.add("ck-boxed", depth % 2 ? "ck-odd" : "ck-even");
    const kids = (children.get(comment.id) || []).filter((c) => visible(c, children));
    if (kids.length) {
      node.append(el("div", { class: "ck-children" }, kids.map((c) => treeNode(view, c, children, depth + 1))));
    }
    return node;
  }

  function threadCard(view, root, children, orphaned) {
    const replies = [];
    const collect = (id) => {
      for (const c of children.get(id) || []) {
        if (visible(c, children)) replies.push(c);
        collect(c.id);
      }
    };
    collect(root.id);

    const card = el(
      "div",
      { class: "ck-card", "data-thread": root.id },
      el("button", { class: "ck-close", type: "button", "aria-label": "Close", text: "×", onclick: (e) => { e.stopPropagation(); setActive(view, null); } }),
      orphaned && el("div", { class: "ck-orphan", text: `On text that has since changed: “${root.anchor.quote}”` }),
      commentNode(view, root, { reply: true }),
      replies.length > 0 && el("div", { class: "ck-more", text: `${replies.length} ${replies.length === 1 ? "reply" : "replies"}` }),
      replies.map((c) => commentNode(view, c, { compact: true, reply: true })),
    );
    card.addEventListener("click", () => {
      if (view.activeId !== root.id) setActive(view, root.id);
    });
    return card;
  }

  function setActive(view, id, { open = true } = {}) {
    // Opening another thread closes an unfinished comment on a passage.
    if (view.draft && id !== "draft") {
      view.draft = null;
      unhighlight(view.post, 'mark.ck-hl[data-ck="draft"]');
      view.rail.querySelector(".ck-draft")?.remove();
    }
    view.activeId = id;
    for (const card of view.rail.querySelectorAll(".ck-card")) {
      card.classList.toggle("ck-active", card.dataset.thread === String(id));
    }
    for (const mark of view.post.querySelectorAll("mark.ck-hl")) {
      mark.classList.toggle("ck-active", mark.dataset.ck === String(id));
    }
    if (open) view.rail.classList.toggle("ck-open", id != null);
    if (id == null) view.rail.classList.remove("ck-open");
    layoutRail(view);
  }

  // Wide screens: cards sit next to their highlight, pushed down so they never overlap.
  function layoutRail(view) {
    const cards = [...view.rail.children];
    if (!WIDE.matches) {
      for (const card of cards) {
        card.style.top = "";
        card.classList.remove("ck-folded");
      }
      return;
    }
    const railTop = view.rail.getBoundingClientRect().top;
    const wanted = (card) => {
      const mark = view.post.querySelector(`mark.ck-hl[data-ck="${card.dataset.thread}"]`);
      return mark ? mark.getBoundingClientRect().top - railTop - 12 : Infinity;
    };
    const placed = cards.map((card) => ({ card, top: wanted(card) })).sort((a, b) => a.top - b.top);
    // A thread's replies are folded away if showing them would push the next card down,
    // unless it is the selected thread.
    let y = 0;
    placed.forEach(({ card, top }, i) => {
      const at = Math.max(Number.isFinite(top) ? top : y, y);
      card.classList.remove("ck-folded");
      const next = placed[i + 1]?.top ?? Infinity;
      if (!card.classList.contains("ck-active") && card.querySelector(".ck-more") && at + card.offsetHeight + 10 > next) {
        card.classList.add("ck-folded");
      }
      card.style.top = `${at}px`;
      y = at + card.offsetHeight + 10;
    });
  }

  // ---------- a single comment ----------

  function commentNode(view, comment, { reply = false, compact = false }) {
    const node = el("div", { class: `ck-comment${compact ? " ck-compact" : ""}`, "data-id": comment.id });
    if (comment.deleted) {
      node.append(el("div", { class: "ck-deleted", text: "[deleted]" }));
      return node;
    }

    const head = el(
      "div",
      { class: "ck-head" },
      el("span", { class: "ck-name", text: comment.author.name }),
      comment.author.isAdmin && el("span", { class: "ck-author-tag", text: "author" }),
      comment.public && el("span", { class: "ck-public-tag", text: "public" }),
      el("span", { class: "ck-date", text: formatDate(comment.createdAt) }),
    );
    if (comment.editedAt) {
      head.append(
        me.isAdmin
          ? el("button", { class: "ck-edited ck-link", type: "button", text: "(edited)", title: "Show edit history", onclick: () => toggleHistory(node, comment) })
          : el("span", { class: "ck-edited", text: "(edited)" }),
      );
    }

    const body = el("div", { class: "ck-body ck-md" }, ...markdown(comment.body || ""));
    node.append(head);
    if (comment.body) node.append(body);
    if (comment.audio) node.append(voiceNode(comment));

    const actions = el("div", { class: "ck-actions" }, reactionBar(comment));
    if (reply) {
      actions.append(
        el("button", {
          class: "ck-link", type: "button", text: "Reply",
          onclick: () => {
            if (node.querySelector(":scope > .ck-composer")) return;
            const box = composer({
              placeholder: `Reply to ${comment.author.name}…`,
              submitLabel: "Reply",
              onSubmit: async (input) => {
                await api(`/api/posts/${view.post.id}/comments`, {
                  method: "POST",
                  form: commentForm({ ...input, parentId: comment.id }),
                });
                await load(view);
              },
              onCancel: () => box.node.remove(),
            });
            actions.after(box.node);
            box.focus();
          },
        }),
      );
    }
    if (comment.mine) {
      actions.append(
        el("button", {
          class: "ck-link", type: "button", text: "Edit",
          onclick: () => {
            const box = composer({
              initial: comment.body,
              submitLabel: "Save",
              allowAudio: false,
              onSubmit: async ({ body: text }) => {
                await api(`/api/comments/${comment.id}`, { method: "PATCH", json: { body: text } });
                await load(view);
              },
              onCancel: () => box.node.replaceWith(body),
            });
            if (body.isConnected) body.replaceWith(box.node);
            else head.after(box.node);
            box.focus();
          },
        }),
      );
    }
    // Highlight threads are private unless Calum makes them public; replies follow the first comment.
    if (me.isAdmin && comment.anchor) {
      actions.append(
        el("button", {
          class: "ck-link", type: "button", text: comment.public ? "Make private" : "Make public",
          onclick: async () => {
            await api(`/api/comments/${comment.id}/public`, { method: "POST", json: { public: !comment.public } });
            await load(view);
          },
        }),
      );
    }
    if (me.isAdmin) {
      actions.append(
        el("button", {
          class: "ck-link ck-danger", type: "button", text: "Delete",
          onclick: async () => {
            if (!window.confirm("Delete this comment?")) return;
            await api(`/api/comments/${comment.id}`, { method: "DELETE" });
            if (view.activeId === comment.id) view.activeId = null;
            await load(view);
          },
        }),
      );
    }
    node.append(actions);
    return node;
  }

  async function toggleHistory(node, comment) {
    const open = node.querySelector(":scope > .ck-history");
    if (open) return open.remove();
    const { versions } = await api(`/api/comments/${comment.id}/history`);
    const history = el(
      "div",
      { class: "ck-history" },
      el("div", { class: "ck-history-title", text: "Earlier versions" }),
      versions.map((v) =>
        el("div", { class: "ck-version" },
          el("div", { class: "ck-date", text: `replaced ${formatDate(v.replacedAt)}` }),
          el("div", { class: "ck-body", text: v.body || "(empty)" })),
      ),
    );
    node.querySelector(":scope > .ck-head").after(history);
  }

  function voiceNode(comment) {
    const play = el("button", { class: "ck-btn ck-play", type: "button" });
    play.innerHTML = `${MIC_ICON}<span></span>`;
    play.lastChild.textContent = `Play voice note · ${formatSeconds(comment.audio.seconds)}`;
    play.addEventListener("click", async () => {
      play.disabled = true;
      try {
        const response = await fetch(`${API}/api/comments/${comment.id}/audio`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error();
        const audio = el("audio", { controls: true, src: URL.createObjectURL(await response.blob()) });
        play.replaceWith(audio);
        audio.play().catch(() => {});
      } catch {
        play.disabled = false;
        play.lastChild.textContent = "Couldn't load the voice note, try again";
      }
    });
    return el("div", { class: "ck-voice" }, play, transcriptNode(comment));
  }

  function transcriptNode(comment) {
    if (comment.transcriptStatus === "pending") {
      return el("div", { class: "ck-transcript-status", "data-transcript-for": comment.id, text: "Transcribing…" });
    }
    if (comment.transcriptStatus === "done" && comment.transcript) {
      return el("div", { class: "ck-transcript" },
        el("div", { class: "ck-transcript-label", text: "Transcript" }),
        el("div", { class: "ck-body", text: comment.transcript }));
    }
    return el("div", { class: "ck-transcript-status", text: "No transcript available" });
  }

  function reactionBar(comment) {
    const bar = el("span", { class: "ck-reactions" });
    const draw = (reactions) => {
      const picker = el("span", { class: "ck-picker", hidden: true },
        EMOJI.map((emoji) => el("button", { type: "button", text: emoji, onclick: () => toggle(emoji) })));
      bar.replaceChildren(
        ...reactions.map((r) =>
          el("button", {
            class: `ck-chip${r.mine ? " ck-mine" : ""}`, type: "button",
            title: r.names.join(", "), onclick: () => toggle(r.emoji),
          }, `${r.emoji} ${r.count}`)),
        el("span", { class: "ck-picker-wrap" },
          el("button", {
            class: "ck-chip ck-add", type: "button", title: "React", text: "☺︎+",
            onclick: (e) => { e.stopPropagation(); picker.hidden = !picker.hidden; },
          }),
          picker),
      );
    };
    const toggle = async (emoji) => {
      const { reactions } = await api(`/api/comments/${comment.id}/reactions`, { method: "POST", json: { emoji } });
      comment.reactions = reactions;
      draw(reactions);
    };
    draw(comment.reactions);
    return bar;
  }

  document.addEventListener("click", (event) => {
    for (const picker of document.querySelectorAll(".ck-picker:not([hidden])")) {
      if (!picker.parentElement.contains(event.target)) picker.hidden = true;
    }
  });

  // ---------- commenting on selected text ----------

  const selectButton = el("button", { class: "ck-ui ck-select-btn", type: "button", hidden: true });
  selectButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 3v-3h-2z"></path></svg><span>Comment</span>';
  let pending = null; // { view, anchor, rect }

  function currentView() {
    const post = document.querySelector("article.post:target");
    return post && views.get(post.id);
  }

  function onSelectionChange() {
    const view = currentView();
    const selection = document.getSelection();
    pending = null;
    selectButton.hidden = true;
    if (!view || !selection || selection.isCollapsed || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const container = range.commonAncestorContainer;
    const element = container.nodeType === 1 ? container : container.parentElement;
    if (!view.post.contains(element) || element.closest(".ck-ui")) return;
    const anchor = makeAnchor(range, view.post);
    if (!anchor || anchor.quote.length > 2000) return;
    const rect = range.getBoundingClientRect();
    pending = { view, anchor };
    selectButton.hidden = false;
    if (WIDE.matches || window.matchMedia("(hover: hover)").matches) {
      selectButton.classList.remove("ck-docked");
      selectButton.style.top = `${Math.max(8, rect.top - 44)}px`;
      selectButton.style.left = `${Math.min(window.innerWidth - 120, rect.left + rect.width / 2 - 50)}px`;
    } else {
      selectButton.classList.add("ck-docked");
      selectButton.style.top = selectButton.style.left = "";
    }
  }

  let selectionTimer;
  document.addEventListener("selectionchange", () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(onSelectionChange, 150);
  });
  window.addEventListener("scroll", () => { if (!selectButton.classList.contains("ck-docked")) selectButton.hidden = true; }, { passive: true });
  selectButton.addEventListener("pointerdown", (event) => event.preventDefault()); // keep the selection
  selectButton.addEventListener("click", () => {
    if (!pending) return;
    const { view, anchor } = pending;
    selectButton.hidden = true;
    document.getSelection().removeAllRanges();
    startDraft(view, anchor);
  });

  function startDraft(view, anchor) {
    if (view.draft) cancelDraft(view);
    const box = composer({
      placeholder: "Comment on this passage…",
      onSubmit: async (input) => {
        const { id } = await api(`/api/posts/${view.post.id}/comments`, {
          method: "POST",
          form: commentForm({ ...input, anchor }),
        });
        view.draft = null;
        view.activeId = id;
        await load(view);
      },
      onCancel: () => cancelDraft(view),
    });
    const card = el("div", { class: "ck-card ck-draft", "data-thread": "draft" },
      el("button", { class: "ck-close", type: "button", "aria-label": "Close", text: "×", onclick: () => cancelDraft(view) }),
      el("div", { class: "ck-head" }, el("span", { class: "ck-name", text: me.name })),
      box.node);
    view.draft = { anchor, card };
    view.activeId = "draft";
    render(view);
    setActive(view, "draft");
    box.focus();
  }

  function cancelDraft(view) {
    view.draft = null;
    unhighlight(view.post, 'mark.ck-hl[data-ck="draft"]');
    view.rail.querySelector(".ck-draft")?.remove();
    setActive(view, null);
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const view = currentView();
    if (!view) return;
    if (view.draft) cancelDraft(view);
    else if (view.activeId != null) setActive(view, null);
  });

  // ---------- start ----------

  async function mountCurrent() {
    selectButton.hidden = true;
    const post = document.querySelector("article.post:target");
    if (!post) return;
    if (!views.has(post.id)) views.set(post.id, createView(post));
    await load(views.get(post.id)).catch((e) => console.warn("Comments:", e.message));
  }

  // Group link: ask for a name once, then keep the personal token the backend hands out.
  function askToJoin() {
    return new Promise((resolve) => {
      const input = el("input", { class: "ck-name-input", maxlength: 60, placeholder: "Your name", "aria-label": "Your name" });
      const error = el("div", { class: "ck-error" });
      const join = el("button", { class: "ck-btn ck-primary", type: "submit", text: "Join" });
      const later = el("button", { class: "ck-btn ck-quiet", type: "button", text: "Not now", onclick: () => { box.remove(); resolve(null); } });
      const box = el(
        "form",
        { class: "ck-ui ck-join" },
        el("div", { class: "ck-join-title", text: "You're invited to comment on Calum's posts" }),
        el("div", { class: "ck-identity", text: "Pick the name others will see next to your comments." }),
        input,
        el("div", { class: "ck-toolbar" }, el("span", { class: "ck-spacer" }), later, join),
        error,
      );
      box.addEventListener("submit", async (event) => {
        event.preventDefault();
        const name = input.value.trim();
        if (!name) return input.focus();
        join.disabled = true;
        try {
          const response = await fetch(`${API}/api/join`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: joinToken, name }),
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (response.status === 401) store.del(JOIN_KEY);
            throw new Error(data.error || "Couldn't join");
          }
          store.set(TOKEN_KEY, data.token);
          store.del(JOIN_KEY);
          box.remove();
          resolve(data.token);
        } catch (e) {
          error.textContent = e.message;
          join.disabled = false;
        }
      });
      document.body.append(box);
      input.focus();
    });
  }

  (async () => {
    if (!token) {
      token = await askToJoin();
      if (!token) return;
    }
    try {
      me = await api("/api/me");
    } catch (e) {
      console.warn("Comments disabled:", e.message);
      return;
    }
    document.body.append(selectButton);
    window.addEventListener("hashchange", mountCurrent);
    WIDE.addEventListener("change", () => views.forEach(layoutRail));
    document.fonts?.ready.then(() => views.forEach(layoutRail));
    mountCurrent();
  })();
})();
