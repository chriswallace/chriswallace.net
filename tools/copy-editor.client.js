// The copy editor's side of the page, added by tools/copy-editor.mjs. It makes the words in the windows editable
// in place: press a line of text to edit it, Enter or a press elsewhere to save, Escape to undo. Each save is
// written to index.html by the server. Links inside the words keep working as links in the file, but pressing
// one here places the caret in it.
(function () {
  "use strict";
  var BLOCKS = ".win-body :is(h1, h2, h3, h4, h5, p, li, dt, dd, figcaption, blockquote)";
  var INLINE = /^(A|B|I|EM|STRONG|SPAN|BR|CODE|SMALL|SUP|SUB|ABBR|TIME|MARK|S|U)$/;
  var SKIP = "#term-guide,.gallery-sheet, .work-rail, .gallery-rail, .lands-keys, .term-keys, [aria-hidden='true'], noscript";
  var editing = null, before = "";

  // Only blocks of words: no pictures, keys or blocks inside them, and no line inside another editable line.
  function editable(el) {
    if (el.closest(SKIP)) return false;
    if (!el.textContent.trim()) return false;
    for (var i = 0; i < el.children.length; i++) {
      var c = el.children[i];
      if (!INLINE.test(c.tagName) || c.querySelector("img, video, canvas, button, input, svg")) return false;
    }
    return true;
  }
  var plainOk = (function () { var d = document.createElement("div"); d.contentEditable = "plaintext-only"; return d.contentEditable === "plaintext-only"; })();
  var marked = Array.prototype.filter.call(document.querySelectorAll(BLOCKS), editable).filter(function (el) {
    return !el.parentElement.closest("[data-copy]");
  });
  marked.forEach(function (el) { el.setAttribute("data-copy", ""); el.contentEditable = plainOk ? "plaintext-only" : "true"; el.spellcheck = true; });

  var css = document.createElement("style");
  css.textContent =
    "[data-copy]{outline:1px dashed transparent;outline-offset:3px;cursor:text}" +
    "[data-copy]:hover{outline-color:rgb(255 214 0 / .7)}" +
    "[data-copy]:focus{outline:2px solid #ffd600;outline-offset:3px}" +
    "[data-copy].copy-bad{outline:2px solid #ff4d4d}" +
    ".copy-badge{position:fixed;left:12px;bottom:12px;z-index:9999;max-width:min(560px,calc(100vw - 24px));padding:8px 12px;" +
    "background:#0e1024;color:#e6e9ff;border:2px solid #ffd600;font:400 13px/1.4 var(--ui, monospace);box-shadow:4px 4px 0 rgb(0 0 0 / .5)}" +
    ".copy-badge b{color:#ffd600;font-weight:400}";
  document.head.appendChild(css);
  var badge = document.createElement("div");
  badge.className = "copy-badge";
  badge.setAttribute("role", "status");
  document.body.appendChild(badge);
  function say(html) { badge.innerHTML = "<b>Copy editor</b> · " + html; }
  say(marked.length + " blocks of words can be edited. Press one to edit; Enter saves, Escape undoes.");

  function clean(html) { return html.replace(/(<br\s*\/?>\s*)+$/i, "").replace(/&nbsp;/g, " ").trim(); }

  document.addEventListener("focusin", function (e) {
    var el = e.target.closest && e.target.closest("[data-copy]");
    if (!el) return;
    editing = el; before = clean(el.innerHTML);
    el.classList.remove("copy-bad");
  });
  document.addEventListener("focusout", function (e) {
    var el = e.target.closest && e.target.closest("[data-copy]");
    if (!el || el !== editing) return;
    editing = null;
    var after = clean(el.innerHTML), was = before;
    if (after === was) return;
    if (!el.textContent.trim()) { el.innerHTML = was; say("A block can’t be emptied here. Remove it in the file."); return; }
    say("Saving…");
    var at = el.getAttribute("data-copy-at");     // where the block's words start in index.html, set by the server
    fetch("/__copy/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ before: was, after: after, at: at === null ? null : +at }) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r.ok) {
          // the words after this edit have moved in the file: move their places by the same amount
          if (r.delta) Array.prototype.forEach.call(document.querySelectorAll("[data-copy-at]"), function (b) {
            var n = +b.getAttribute("data-copy-at");
            if (n > r.at) b.setAttribute("data-copy-at", n + r.delta);
          });
          say("Saved to index.html.");
          return;
        }
        el.innerHTML = was; el.classList.add("copy-bad");
        say("Not saved: " + r.why);
      })
      .catch(function () { el.innerHTML = was; el.classList.add("copy-bad"); say("Not saved: the copy editor isn’t running."); });
  });

  // Keys typed into the words stay there: the page's own shortcuts (j and k in Art, Escape for a window) don't see them.
  window.addEventListener("keydown", function (e) {
    var el = e.target.closest && e.target.closest("[data-copy]");
    if (!el) return;
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); el.blur(); }
    else if (e.key === "Escape") { e.preventDefault(); el.innerHTML = before; el.blur(); }
  }, true);
  // A press on the words places the caret there. The window manager focuses the window on a press, so the editor
  // puts the focus back on the words. A press on a link in the words doesn't open a window or another site.
  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest("[data-copy]");
    if (!el) return;
    if (e.target.closest("a")) { e.preventDefault(); e.stopPropagation(); }
    if (document.activeElement === el) return;
    el.focus({ preventScroll: true });
    var range = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    if (!range && document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(e.clientX, e.clientY);
      if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); }
    }
    if (range && el.contains(range.startContainer)) { var sel = getSelection(); sel.removeAllRanges(); sel.addRange(range); }
  }, true);
  // Pasted text comes in as plain words.
  document.addEventListener("paste", function (e) {
    if (!(e.target.closest && e.target.closest("[data-copy]"))) return;
    e.preventDefault();
    document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain").replace(/\s+/g, " "));
  }, true);
})();
