import { heading, body } from "./card-metrics.mjs";

const width = (text, font, size) =>
  Array.from(text).reduce((total, c) => total + (font[c] ?? 1000), 0) * size / 1000;

function wrap(text, font, size, limit) {
  const rows = [];
  let row = "";
  for (const word of text.split(/\s+/)) {
    const next = row ? row + " " + word : word;
    if (width(next, font, size) <= limit) { row = next; continue; }
    if (row) rows.push(row);
    row = "";
    for (const c of word) {
      if (width(row + c, font, size) > limit) { rows.push(row); row = ""; }
      row += c;
    }
  }
  if (row) rows.push(row);
  return rows;
}

function fit(rows, max, font, size) {
  if (rows.length <= max) return rows;
  const visible = rows.slice(0, max);
  let last = visible.pop();
  while (width(last + "…", font, size) > 1040) last = Array.from(last).slice(0, -1).join("");
  return [...visible, last.trimEnd() + "…"];
}

function xml(text) {
  return text.replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S} ]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function bannerSvg(title, excerpt) {
  let size = 68;
  let lines = wrap(title, heading, size, 1040);
  while (lines.length > 2 && size > 52) {
    size -= 4;
    lines = wrap(title, heading, size, 1040);
  }
  // Balance short final lines without increasing the line count.
  for (let limit = 1000; limit >= 750; limit -= 40) {
    const balanced = wrap(title, heading, size, limit);
    if (balanced.length > lines.length) break;
    lines = balanced;
  }
  lines = fit(lines, 3, heading, size);
  const leading = Math.round(size * 1.18);
  const text = fit(wrap(excerpt, body, 40, 1040), lines.length === 3 ? 4 : 5, body, 40);
  const top = (630 - (lines.length * leading + 48 + text.length * 50)) / 2;
  const mid = top + lines.length * leading + 17;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#FFFAEE"/>
    <rect x="20" y="20" width="1160" height="590" rx="24" fill="none" stroke="#CEAB70" stroke-width="2"/>
    <g text-anchor="middle" fill="#34241B" font-family="Lora" font-weight="600" font-size="${size}">
    ${lines.map((line,i)=>`<text x="600" y="${top + size * .92 + i * leading}">${xml(line)}</text>`).join("")}
    </g>
    <g transform="translate(600 ${mid})" fill="#A37734">
      <path d="M-130 -1H-22V1H-130ZM22 -1H130V1H22ZM0 -14Q2 -2 13 0Q2 2 0 14Q-2 2 -13 0Q-2 -2 0 -14"/>
    </g>
    <g text-anchor="middle" fill="#594436" font-family="Source Sans 3" font-size="40">
    ${text.map((line,i)=>`<text x="600" y="${mid + 65 + i * 50}">${xml(line)}</text>`).join("")}
    </g>
  </svg>`;
}
