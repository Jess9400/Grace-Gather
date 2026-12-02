import type { Language } from "./content";
import type { StudyNote } from "./study-notebook";
import { noteSegments } from "./note-format";
import copy from "./notebook-copy.json";
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function noteTimestamp(value: string, language: Language) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString(language, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
}
export function notebookHTML(notes: StudyNote[], language: Language) {
  const c = copy[language];
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><title>Grace &amp; Gather</title><style>body{max-width:740px;margin:40px auto;padding:24px;font-family:Georgia,serif;color:#302C28;line-height:1.65}article{break-inside:avoid;border-top:1px solid #ddd;padding:22px 0}.meta{font:14px sans-serif;color:#655a4e}p{white-space:pre-wrap;overflow-wrap:anywhere}mark{background:#ead397}h2{margin-bottom:4px}@page{margin:20mm}</style><h1>Grace &amp; Gather</h1><p class="meta">${c.personal}</p>${notes
    .map(
      (n) =>
        `<article><h2>${escape(n.reference)}</h2><div class="meta">${escape(n.kind === "devotional" ? c.devotional : n.kind === "plan" ? c.plan : c.personal)} · ${escape(`${n.created_at ? `${c.created} ${noteTimestamp(n.created_at, language)} · ` : ""}${c.updated} ${noteTimestamp(n.updated_at, language)}`)}</div><p>${noteSegments(
          n.body,
          n.formatting,
        )
          .map((s) => {
            let text = escape(s.text);
            if (s.styles.includes("bold")) text = `<strong>${text}</strong>`;
            if (s.styles.includes("underline")) text = `<u>${text}</u>`;
            if (s.styles.includes("highlight")) text = `<mark>${text}</mark>`;
            return text;
          })
          .join("")}</p></article>`,
    )
    .join("")}</html>`;
}
