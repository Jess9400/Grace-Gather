import { type Kind, languages, letters } from "./copy.ts";
import { render } from "./render.ts";
import { preview } from "./preview.ts";
function expect(b: boolean) {
  if (!b) throw Error("letter invariant failed");
}
for (const lang of languages) {
  Deno.test(lang + " all letters, safe footer, series and proofs", () => {
    const p = preview(lang);
    expect(
      !/href=|undefined/.test(p.html) &&
        new TextEncoder().encode(p.html).length < 90000,
    );
    const footer = { remove: "example-stop", address: "Example" };
    for (const kind of Object.keys(letters) as Kind[]) {
      const days = kind === "study" || kind === "prayer" ? 7 : 1;
      const seen = new Set<string>();
      for (let day = 1; day <= days; day++) {
        const m = render({ kind, lang, day }, footer);
        expect(
          !!m.subject && !m.html.includes("undefined") &&
            m.html.includes("utm_campaign=" + kind) &&
            m.html.includes("#unsubscribe=example-stop") &&
            m.text.includes("#preferences=example-stop"),
        );
        seen.add(m.text);
      }
      expect(seen.size === days);
    }
    const confirm = render({
      kind: "welcome",
      lang,
      subject: "<img>",
      body: "<script>",
    }, { ...footer, confirm: "example" });
    expect(
      confirm.html.includes("#confirm=example") &&
        !confirm.html.includes("<script>") &&
        !confirm.html.includes("#preferences="),
    );
  });
}
