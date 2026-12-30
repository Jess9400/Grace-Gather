import {
  type Kind,
  type Lang,
  languages,
  letters,
  series,
  ui,
} from "./copy.ts";
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const site = "https://www.graceandgather.online/";
const app = "https://app.graceandgather.online/";
export type Job = {
  kind: Kind;
  lang: Lang;
  day?: number;
  detail?: string;
  path?: string;
  subject?: string;
  body?: string;
};
export function render(
  j: Job,
  live?: { remove: string; address: string; confirm?: string },
) {
  const { lang, kind, day = 1 } = j;
  const [prefs, stop, test, label, reason, confirm] = ui[lang];
  const entry = letters[kind];
  const [title, message, action] = entry[languages.indexOf(lang) + 1].split(
    "|",
  );
  const daily = kind === "study" || kind === "prayer";
  const note = daily ? series[kind][lang].split("|")[day - 1] : j.detail || "";
  if (daily && !note) throw Error("bad day");
  const subject = j.subject || title + (daily ? " · " + label + " " + day : "");
  const body = j.body || message;
  const dest = new URL(j.path || entry[0], app);
  if (dest.origin !== new URL(app).origin) throw Error("bad link");
  dest.searchParams.set("lang", lang);
  dest.searchParams.set("utm_source", "newsletter");
  dest.searchParams.set("utm_medium", "email");
  dest.searchParams.set("utm_campaign", kind);
  const base = site + "?lang=" + lang + "#";
  const url = live?.confirm ? base + "confirm=" + live.confirm : dest.href;
  const remove = base + "unsubscribe=" + live?.remove;
  const settings = base + "preferences=" + live?.remove;
  const button = live?.confirm ? confirm : action;
  const link = (href: string, text: string, style = "") =>
    "<a " + (live ? 'href="' + esc(href) + '"' : "") +
    ' style="color:#644620;' + style + '">' + esc(text) + "</a>";
  const text = [
    subject,
    body,
    note,
    button,
    live ? url : test,
    live && !live.confirm ? prefs + " " + settings : "",
    live ? stop + " " + remove : "",
    live?.address,
  ].filter(Boolean).join("\n\n");
  const html =
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" lang="${lang}" style="background:#f4ede1;font-family:Arial,sans-serif;color:#38271e"><tr><td align="center" style="padding:26px 12px">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;text-align:center;background:#fffdf8;border-radius:22px"><tr><td bgcolor="#352417" style="border-radius:22px 22px 0 0;padding:22px;background-color:#352417;background-image:radial-gradient(ellipse at top,#654626,#291b12);color:#f5dfac;font:bold 13px Arial;letter-spacing:3px"><img src="${site}favicon.png" width="60" height="60" alt="" style="display:block;margin:0 auto 12px;border-radius:50%">GRACE &amp; GATHER</td></tr>
 <tr><td style="padding:28px 7% 34px">${
      live ? "" : "<small>" + test.toUpperCase() + "</small>"
    }
 <h1 style="font:normal 31px/1.18 Georgia,serif;margin:12px 0">${
      esc(subject)
    }</h1>
 <p style="font-size:17px;line-height:1.6;color:#604e40;margin:16px 0 24px">${
      esc(body).replaceAll("\n", "<br>")
    }</p>
 ${
      note
        ? '<p style="background:#fbf3e3;border-radius:12px;padding:16px;font:italic 19px/1.5 Georgia;margin:0 0 22px">' +
          esc(note) + "</p>"
        : ""
    }
 ${
      link(
        url,
        button,
        "display:inline-block;padding:15px 23px;background:#402a1a;color:#ffe2ab;text-decoration:none;border-radius:32px;font-weight:bold",
      )
    }</td></tr>
 <tr><td style="border-top:1px solid #eee2cf;padding:18px;color:#746353;font-size:13px;line-height:1.7">${
      live?.confirm ? "" : reason + "<br>" + link(settings, prefs) + " · "
    }${link(remove, stop)}<br>${
      esc(live?.address || test)
    }</td></tr></table></td></tr></table>`;
  return { subject, html, text };
}
