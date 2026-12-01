export type StoryBlock = { kind: "paragraph" | "heading"; text: string };

const normalized = (text: string) =>
  text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();

/** Reflow extraction artifacts without rewriting the publisher's words. */
export function publisherBlocks(pages: string[], title: string): StoryBlock[] {
  const blocks: StoryBlock[] = [];
  for (const page of pages) {
    let text = page.replace(/\r\n?/g, "\n").trim();
    // The app already displays the title. Only remove an exact leading copy,
    // including the common PDF "Topic: … <title>" cover line.
    const firstBreak = text.indexOf("\n");
    if (firstBreak >= 0 && /^Topic:/i.test(text.slice(0, firstBreak)))
      text = text.slice(firstBreak + 1).trimStart();
    else if (/^Topic:/i.test(text) && title) {
      const pos = text.toLocaleLowerCase().indexOf(title.toLocaleLowerCase());
      if (pos >= 0 && pos < 180) text = text.slice(pos).trimStart();
    }
    if (
      title &&
      normalized(text.slice(0, title.length)) === normalized(title) &&
      /^(?:\s|[:—–-]|$)/.test(text.slice(title.length))
    )
      text = text.slice(title.length).replace(/^\s*[:—–-]?\s*/, "");
    for (const part of text.split(/\n\s*\n/).filter((x) => x.trim())) {
      const value = part
        .replace(/\s*\n\s*/g, " ")
        .replace(/[ \t]+/g, " ")
        .trim();
      if (
        !value ||
        normalized(value) === normalized(title) ||
        /^\d+$/.test(value)
      )
        continue;
      // These are source headings, not generated interpretation or summaries.
      const sections = value.split(
        /\s+(?=(?:Closing Prayer|Reflection Questions|Questions for Reflection|Prayer):?\s)/,
      );
      for (const section of sections) {
        const match = section.match(
          /^(Closing Prayer|Reflection Questions|Questions for Reflection|Prayer):?\s+([\s\S]+)$/,
        );
        if (match) {
          blocks.push(
            { kind: "heading", text: match[1] },
            { kind: "paragraph", text: match[2] },
          );
        } else if (
          section.length < 90 &&
          !/[.!?]$/.test(section) &&
          /^\p{Lu}/u.test(section) &&
          !/[“”"“]/.test(section)
        ) {
          // A standalone short line from the PDF can be a heading.
          blocks.push({ kind: "heading", text: section });
        } else {
          // Older cached responses can be one flattened paragraph. Break only
          // at sentence boundaries, keeping every sentence in its original order.
          const sentences = section.split(/(?<=[.!?])\s+(?=[\p{Lu}“"])/u);
          let paragraph = "";
          for (const sentence of sentences) {
            paragraph = [paragraph, sentence.trim()].filter(Boolean).join(" ");
            if (paragraph.length >= 420) {
              blocks.push({ kind: "paragraph", text: paragraph });
              paragraph = "";
            }
          }
          if (paragraph) blocks.push({ kind: "paragraph", text: paragraph });
        }
      }
    }
  }
  return blocks;
}

export function storyExcerpt(text: string, max = 240) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const end = clean.lastIndexOf(" ", max);
  return clean.slice(0, end > max / 2 ? end : max).trimEnd() + "…";
}
