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
    if (blocks.length === 0) {
      // A PDF may put Topic, cover title and the opening paragraph on the
      // same extracted line. Remove a matching title before stripping metadata,
      // otherwise the story's entire first paragraph can disappear.
      const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const titlePattern = escapedTitle.replace(/[’']/g, "[’']");
      const match = title ? new RegExp(titlePattern, "i").exec(text) : null;
      if (
        match &&
        match.index < 180 &&
        (match.index === 0 || /^Topic:/i.test(text))
      ) {
        text = text
          .slice(match.index + match[0].length)
          .trimStart()
          .replace(/^[?:—–!.”"]+(?:\s+|$)/, "")
          .trimStart();
      } else if (/^Topic:/i.test(text)) {
        const firstBreak = text.indexOf("\n");
        // Keep ambiguous flattened metadata out of a quotation. The reader still
        // has the full document; do not silently discard its first paragraph.
        if (firstBreak >= 0 && firstBreak <= 180) {
          text = text.slice(firstBreak + 1).trim();
          const cover = text.split(/\n\s*\n/)[0];
          if (cover && cover.length < 100 && !/[.!?]$/.test(cover))
            text = text.slice(cover.length).trim();
        }
      }
    }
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
        /(?<!Closing)\s+(?=(?:Closing Prayer|Reflection Questions|Questions for Reflection|Prayer):?\s)/,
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
