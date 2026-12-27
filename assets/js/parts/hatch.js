// A referral going through the wall of the clinic. What is on this side can be typed in; what comes out on the other is
// what Caduceus's de-identifier (safe-harbor.js) makes of it, on every keystroke, with a stamp over that exact text.
// Nothing typed here leaves the page.

import { clean, deidentify } from "./safe-harbor.js";

export const POLICY = "safe-harbor/2";
const ROOM = 1200; // characters, on a sheet this size
const NUMBER = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/** What to say about a text and what became of it. `through` is a name that is still in it, and that no chart knows. */
export function tell({ marks: { length }, refused }, note, through) {
  if (refused) return "Something the chart knows is still in it, so it isn’t stamped, and it stays here.";
  if (through) return `${through} got through. The chart doesn’t know ${note.unknown.who}, and a name has no shape to look for. Only something that reads the sentence could tell.`;
  if (!length) return "Nothing in it says who this is, as far as the chart and the patterns can tell.";
  return `${NUMBER[length] ?? length} ${length === 1 ? "identifier" : "identifiers"} found. What each placeholder stands for stays in the clinic, which puts the names back into the finished draft.`;
}

export async function initHatch(root) {
  const notes = await (await fetch(new URL("../../data/caduceus-notes.json", import.meta.url))).json();
  const box = root.querySelector("[data-in]");
  const sent = root.querySelector("[data-out]");
  const stamp = root.querySelector("[data-stamp]");
  const said = root.querySelector("[data-said]");
  const add = root.querySelector("[data-add]");
  const picks = [...root.querySelectorAll("[data-note]")];
  const marks = window.Highlight && CSS.highlights ? { all: new Highlight(), one: new Highlight() } : null;
  if (marks) {
    CSS.highlights.set("identifier", marks.all);
    CSS.highlights.set("linked", marks.one);
    marks.one.priority = 1;
  }
  let note = notes[0];
  let made = null;
  let turn = 0;

  /* ---------- The text on this side ---------- */

  /** The text nodes of the box with where each begins; a line break counts as one character. */
  function nodes() {
    const found = [];
    let at = 0;
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        found.push({ node, at });
        at += node.data.length;
      } else if (node.tagName === "BR") at += 1;
    }
    return found;
  }

  const read = () => [...box.childNodes].map((node) => (node.nodeName === "BR" ? "\n" : node.textContent)).join("");

  /** The stretch of the box from one character to another. */
  function stretch({ from, to }) {
    // A mark is counted in characters, and the page counts in halves of them where one needs two.
    const [start, end] = [from, to].map((n) => made.source.slice(0, n).join("").length);
    const all = nodes();
    const place = (offset) => {
      const { node, at } = all.findLast((n) => n.at <= offset) ?? all[0];
      return [node, Math.min(offset - at, node.data.length)];
    };
    const range = new Range();
    range.setStart(...place(start));
    range.setEnd(...place(end));
    return range;
  }

  /* ---------- What comes out on the other ---------- */

  function link(mark) {
    marks?.one.clear();
    if (mark) marks?.one.add(stretch(mark));
    for (const token of sent.querySelectorAll(".token")) token.classList.toggle("token--linked", Boolean(mark) && token.dataset.from === String(mark.from));
  }

  /** Puts another text in the box, with the caret as far from its end as it was. */
  function write(text) {
    const selection = getSelection();
    let behind = null;
    if (selection.rangeCount && box.contains(selection.focusNode)) {
      const rest = new Range();
      rest.selectNodeContents(box);
      rest.setStart(selection.focusNode, selection.focusOffset);
      behind = rest.toString().length;
    }
    box.textContent = text;
    if (behind !== null && box.firstChild) selection.collapse(box.firstChild, Math.max(0, text.length - behind));
  }

  async function show() {
    const mine = ++turn;
    const text = read();
    // Letters written in two characters are joined first, or the marks would drift from the words.
    if (clean(text) !== text) write(clean(text));
    made = deidentify(clean(text), note.patient);
    marks?.all.clear();
    marks?.one.clear();
    for (const mark of made.marks) marks?.all.add(stretch(mark));

    const through = note.unknown && text.includes(note.unknown.line) ? note.unknown.name : null;
    sent.replaceChildren(...made.pieces.flatMap(({ text: piece, mark }) => {
      if (mark) {
        const token = document.createElement("span");
        token.className = "token";
        token.textContent = piece;
        token.dataset.from = mark.from;
        return token;
      }
      if (!through || !piece.includes(through)) return piece;
      const [before, ...after] = piece.split(through);
      const name = document.createElement("b");
      name.className = "through";
      name.textContent = through;
      return [before, name, after.join(through)];
    }));

    const words = tell(made, note, through);
    if (said.textContent !== words) said.textContent = words;
    add.textContent = through ? "Take it out again" : note.unknown.offer;

    stamp.hidden = made.refused;
    if (!crypto.subtle) return;
    const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(made.text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (mine !== turn) return;
    stamp.replaceChildren(POLICY, document.createElement("br"), `${digest.slice(0, 12)}…`);
    stamp.classList.remove("stamp--new");
    void stamp.offsetWidth;
    stamp.classList.add("stamp--new");
  }

  /** The sheet goes in again, and comes out on the other side. */
  function send() {
    root.classList.remove("hatch--sent");
    void root.offsetWidth;
    root.classList.add("hatch--sent");
  }

  /* ---------- What there is to do ---------- */

  function open(id) {
    note = notes.find((n) => n.id === id);
    for (const pick of picks) pick.setAttribute("aria-pressed", String(pick.dataset.note === id));
    box.textContent = note.text;
    show();
    send();
  }

  for (const pick of picks) pick.addEventListener("click", () => open(pick.dataset.note));
  add.addEventListener("click", () => {
    const text = read();
    box.textContent = text.includes(note.unknown.line) ? text.replace(` ${note.unknown.line}`, "").replace(note.unknown.line, "") : `${text.trimEnd()} ${note.unknown.line}`;
    show();
  });
  box.addEventListener("input", (event) => event.isComposing || show());
  box.addEventListener("compositionend", show);
  box.addEventListener("beforeinput", (event) => {
    const more = event.data ?? event.dataTransfer?.getData("text/plain") ?? "";
    if (more && read().length - getSelection().toString().length + more.length > ROOM) event.preventDefault();
  });

  // A placeholder and the words it stands for point at each other.
  sent.addEventListener("pointerover", (event) => {
    const token = event.target.closest(".token");
    link(token && made.marks.find((mark) => String(mark.from) === token.dataset.from));
  });
  sent.addEventListener("pointerleave", () => link(null));
  box.addEventListener("pointermove", ({ clientX, clientY, pointerType, buttons }) => {
    if (pointerType !== "mouse" || buttons) return;
    link(made.marks.find((mark) => [...stretch(mark).getClientRects()].some((r) => clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom)));
  });
  box.addEventListener("pointerleave", () => link(null));

  box.setAttribute("contenteditable", "plaintext-only");
  if (box.contentEditable !== "plaintext-only") box.setAttribute("contenteditable", "true");
  for (const [name, value] of Object.entries({ role: "textbox", "aria-multiline": "true", "aria-label": "The referral. Type in it", spellcheck: "false", autocapitalize: "off", autocorrect: "off", translate: "no" })) box.setAttribute(name, value);
  box.textContent = note.text;
  root.classList.add("hatch--live");
  await show();
  new IntersectionObserver(([entry], watch) => {
    if (!entry.isIntersecting) return;
    watch.disconnect();
    send();
  }, { threshold: 0.4 }).observe(root);
}
