// A short quotation from the actual document, never a generated summary.
export function publisherExcerpt(pages: string[], title: string, max = 240): string {
  let text = pages.join("\n\n").replace(/\r\n?/g,"\n").trim();
  const firstBreak = text.indexOf("\n");
  if (/^Topic:/i.test(text) && firstBreak >= 0) text = text.slice(firstBreak + 1).trim();
  text = text.replace(/\s+/g," ");
  const titleAt = text.toLowerCase().indexOf(title.toLowerCase());
  if (title && titleAt >= 0 && titleAt < 180 && (titleAt === 0 || /^Topic:/i.test(text)))
    text = text.slice(titleAt + title.length).replace(/^\s*[:—–-]?\s*/, "");
  // Exclude document credit lines from a story's opening quotation.
  text = text.replace(/^by Bruce Boyer\s*/i, "").trim();
  if (text.length <= max) return text;
  const end = text.lastIndexOf(" ",max);
  return text.slice(0,end > max/2 ? end : max).trimEnd() + "…";
}
