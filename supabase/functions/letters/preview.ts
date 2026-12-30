import { type Kind, type Lang, letters, ui } from "./copy.ts";
import { render } from "./render.ts";
export function preview(lang: Lang) {
  const demo = Object.keys(letters).map((k) =>
    render({
      kind: k as Kind,
      lang,
      detail: k === "tomorrow" || k === "soon"
        ? "19:00 · São Paulo"
        : k === "milestone"
        ? "✦ 100 ✦"
        : undefined,
    })
  );
  return {
    subject: "[" + ui[lang][2] + " · " + lang.toUpperCase() +
      "] Grace & Gather · " + demo.length,
    html: demo.map((x) => x.html).join(""),
    text: demo.map((x) => x.text).join("\n\n—\n\n"),
  };
}
