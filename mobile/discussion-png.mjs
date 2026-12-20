import { initWasm, Resvg } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm";
import { bannerSvg } from "./discussion-banner.mjs";

let ready;
export async function renderBanner(env, origin, preview) {
  ready ??= initWasm(wasm);
  const fonts = await Promise.all(["lora", "source-sans-3"].map(async name => {
    const response = await env.ASSETS.fetch(origin + "/card-fonts/" + name + ".ttf");
    if (!response.ok) throw Error("Font unavailable");
    return new Uint8Array(await response.arrayBuffer());
  }));
  await ready;
  const renderer = new Resvg(bannerSvg(preview.title, preview.body), {
    font: { fontBuffers: fonts, defaultFontFamily: "Lora" },
  });
  try {
    const image = renderer.render();
    try { return image.asPng(); } finally { image.free(); }
  } finally { renderer.free(); }
}
