// A short quotation from the actual document, never a generated summary.
export function publisherExcerpt(pages: string[], title: string, max = 240): string {
  let text = pages.join("\n\n").replace(/\r\n?/g,"\n").trim();
  // A PDF may put Topic, cover title and the opening paragraph on the
  // same extracted line. Remove a matching title before stripping metadata,
  // otherwise the story's entire first paragraph can disappear.
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const titlePattern = escapedTitle.replace(/[’']/g, "[’']");
  const match = title ? new RegExp(titlePattern, "i").exec(text) : null;
  if (match && match.index < 180 && (match.index === 0 || /^Topic:/i.test(text))) {
    text = text.slice(match.index + match[0].length).trimStart()
      .replace(/^[?:—–!.”"]+(?:\s+|$)/, "").trimStart();
  } else if (/^Topic:/i.test(text)) {
    const firstBreak = text.indexOf("\n");
    // Keep ambiguous flattened metadata out of a quotation. The reader still
    // has the full document; do not silently discard its first paragraph.
    if (firstBreak < 0 || firstBreak > 180) return "";
    text = text.slice(firstBreak + 1).trim();
    const cover = text.split(/\n\s*\n/)[0];
    if (cover && cover.length < 100 && !/[.!?]$/.test(cover))
      text = text.slice(cover.length).trim();
  }
  text = text.replace(/\s+/g, " ");
  // Exclude document credit lines from a story's opening quotation.
  text = text.replace(/^by Bruce Boyer\s*/i, "").trim();
  if (text.length <= max) return text;
  const end = text.lastIndexOf(" ",max);
  return text.slice(0,end > max/2 ? end : max).trimEnd() + "…";
}
