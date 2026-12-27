import { useState } from "react";
import { requireBackend } from "../lib/backend";
import { Card, Button, colors } from "./quiet-ui";
type LinkRow = {
  code: string;
  channel: string;
  lang: string;
  campaign: string;
  topic: string | null;
  enabled: number;
  state: string | null;
  due: number | null;
  copy: string | null;
  remote: string | null;
};
type Report = {
  links: LinkRow[];
  counts: { code: string; event: string; n: number }[];
  apple: { campaign: string; downloads: number; through: string }[];
  connected: string[];
};
const base = "https://app.graceandgather.online/s/";
const apple =
  "https://appstoreconnect.apple.com/apps/6833897169/analytics/acquisition/campaigns?dateSpec=ltd";
const metrics = [
  ["click", "Clicks"],
  ["view", "Guest views"],
  ["attempt", "Comment attempts"],
  ["signin", "Sign-in taps"],
  ["signup", "Web signup signals"],
  ["store", "Store handoffs"],
];
const css = `
.ggmk{font:15px/1.5 system-ui;color:${colors.ink};min-width:0;overflow-wrap:anywhere}
.ggmk h2,.ggmk h3{font:normal 28px Georgia,serif;margin:8px 0 12px}
.ggmk h3{font-size:22px}.ggmk p,.ggmk small{color:${colors.muted}}
.ggmk summary,.ggmk a{color:#e7c98c;cursor:pointer}
.ggmk details{border-top:1px solid #715941;padding:14px 0}
.ggmk label{display:block;margin:10px 0}
.ggmk button,.ggmk select,.ggmk input,.ggmk textarea{font:inherit;box-sizing:border-box;padding:10px;border-radius:10px;background:#1b1612;color:inherit;border:1px solid #907557;max-width:100%;margin:4px 6px 4px 0}
.ggmk button{background:#f1e4cb;color:#302218;cursor:pointer}.ggmk button:disabled{opacity:.55}
.ggmk input:not([type=checkbox]),.ggmk textarea{width:100%}
.ggmk fieldset{padding:0;margin:0;border:0;min-width:0}
.ggmk .numbers{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px;margin:12px 0}
.ggmk .numbers div{padding:10px;border-radius:12px;background:#1b1612}.ggmk b{display:block;font-size:22px}
.ggmk [role=status]{color:#ffe6ad;white-space:pre-line}
`;
async function api(days: number, body?: object) {
  const { data } = await requireBackend().auth.getSession();
  if (!data.session) throw Error("Please sign in again.");
  const result = await fetch("/mkt/admin?days=" + days, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + data.session.access_token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    referrerPolicy: "origin",
  });
  if (!result.headers.get("content-type")?.includes("application/json"))
    throw Error("Campaign service unavailable.");
  const payload = await result.json();
  if (!result.ok) throw Error(payload.error || "Please try again.");
  return payload;
}
export default function Marketing() {
  const [open, show] = useState(false),
    [report, set] = useState<Report | null>(null),
    [days, period] = useState(7),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [draft, edit] = useState({ code: "", copy: "" });
  async function refresh(action?: Record<string, unknown>, range = days) {
    wait(true);
    tell("");
    try {
      if (action) {
        const result = await api(range, action);
        if (action.action === "draft") {
          edit({ code: String(action.code), copy: result.copy });
          return;
        }
        tell(
          action.action === "create"
            ? "Link created · " + base + action.code
            : "Saved.",
        );
      }
      set(await api(range));
      period(range);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Check connection.");
      if (!action) set(null);
    } finally {
      wait(false);
    }
  }
  function counts(code?: string) {
    return (
      <div className="numbers">
        {metrics.map(([key, label]) => (
          <div key={key}>
            <b>
              {report?.counts.reduce(
                (sum, r) =>
                  sum +
                  (r.event === key && (!code || r.code === code) ? r.n : 0),
                0,
              )}
            </b>
            <small>{label}</small>
          </div>
        ))}
      </div>
    );
  }
  return (
    <Card>
      <Button
        title={open ? "Close campaigns" : "Campaigns & tracking"}
        onPress={() => {
          show(!open);
          if (!open) void refresh();
        }}
      />
      {open && (
        <section className="ggmk">
          <style>{css}</style>
          <h2>Campaigns</h2>
          <fieldset disabled={busy}>
            <select
              aria-label="Reporting period"
              value={days}
              onChange={(e) => void refresh(undefined, Number(e.target.value))}
            >
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="0">Lifetime</option>
            </select>
            <button onClick={() => void refresh()}>Refresh</button>
            <div role="status">{busy ? "Loading…" : notice}</div>
            {report && (
              <>
                {counts()}
                <p>
                  UTC, including today. Clicks exclude known previews. Direct
                  links go straight to Apple. Guest actions are browser events
                  and may be incomplete. Store handoffs do not confirm an
                  install.
                </p>
                <details>
                  <summary>Create tracking link</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      let topic = String(data.get("topic") || "").trim();
                      if (topic.startsWith("https://")) {
                        try {
                          const u = new URL(topic);
                          if (
                            u.origin !== location.origin ||
                            u.pathname !== "/discussion" ||
                            !u.searchParams.get("topic")
                          )
                            throw Error();
                          topic = u.searchParams.get("topic")!;
                        } catch {
                          tell("Use a public Grace & Gather discussion URL.");
                          return;
                        }
                      }
                      void refresh({
                        action: "create",
                        channel: data.get("channel"),
                        lang: data.get("lang"),
                        code: data.get("code"),
                        topic,
                        separate: data.has("separate"),
                      });
                    }}
                  >
                    <label>
                      Channel{" "}
                      <select name="channel">
                        {[
                          "facebook",
                          "threads",
                          "youtube",
                          "instagram",
                          "tiktok",
                          "other",
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Preview language{" "}
                      <select name="lang">
                        {["en", "pt", "es", "ru"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Short code · no personal information
                      <input
                        name="code"
                        required
                        minLength={2}
                        maxLength={25}
                        pattern="[a-z0-9][a-z0-9\-]{1,24}"
                        placeholder="fb-pt-01"
                      />
                    </label>
                    <label>
                      Public discussion link or ID
                      <input
                        name="topic"
                        placeholder="Leave blank for the App Store"
                      />
                    </label>
                    <label>
                      <input type="checkbox" name="separate" /> Separate Apple
                      campaign for this link
                    </label>
                    <small>
                      Grouping by channel and language helps reach Apple’s
                      minimum reporting threshold.
                    </small>
                    <br />
                    <button>Create link</button>
                  </form>
                </details>
                <h3>Links and publishing</h3>
                <p>
                  Publishing credentials configured for{" "}
                  {report.connected.join(", ") || "no channels yet"}. Only
                  scheduled posts go out. Times use your device clock.
                </p>
                {report.links.map((l) => (
                  <details key={l.code}>
                    <summary>
                      {l.code} · {l.topic ? "Discussion" : "App Store"} ·{" "}
                      {l.enabled ? l.state || "Active" : "Paused"}
                    </summary>
                    <p>
                      {l.channel} · {l.lang.toUpperCase()} · {l.campaign}
                    </p>
                    {l.enabled === 1 && (
                      <>
                        <span>{base + l.code}</span>{" "}
                        <button
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(base + l.code)
                              .then(
                                () => tell("Copied " + l.code),
                                () => tell("Select the link to copy it."),
                              )
                          }
                        >
                          Copy
                        </button>
                      </>
                    )}
                    {counts(l.code)}
                    {l.topic && (
                      <a
                        href={
                          "/discussion?topic=" + l.topic + "&card=" + l.lang
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Review discussion
                      </a>
                    )}
                    {l.state && (
                      <p>
                        {l.state} ·{" "}
                        {new Date(Number(l.due) * 1000).toLocaleString()} ·{" "}
                        {l.remote || ""}
                        <br />
                        {l.copy}
                      </p>
                    )}
                    {l.state === "queued" && (
                      <button
                        onClick={() =>
                          void refresh({ action: "cancel", code: l.code })
                        }
                      >
                        Cancel post
                      </button>
                    )}
                    {l.enabled === 1 &&
                      l.topic &&
                      ["facebook", "threads"].includes(l.channel) &&
                      (!l.state || l.state === "cancelled") && (
                        <>
                          <button
                            onClick={() =>
                              void refresh({ action: "draft", code: l.code })
                            }
                          >
                            Prepare excerpt
                          </button>
                          {draft.code === l.code && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const form = new FormData(e.currentTarget);
                                if (
                                  confirm(
                                    "Schedule the displayed post on the official " +
                                      l.channel +
                                      " account?",
                                  )
                                )
                                  void refresh({
                                    action: "schedule",
                                    code: l.code,
                                    copy: draft.copy,
                                    approved: form.has("approved"),
                                    due: Math.floor(
                                      new Date(
                                        String(form.get("due")),
                                      ).getTime() / 1000,
                                    ),
                                  });
                              }}
                            >
                              <textarea
                                rows={7}
                                required
                                maxLength={405}
                                value={draft.copy}
                                onChange={(e) =>
                                  edit({ ...draft, copy: e.target.value })
                                }
                              />
                              <p>{base + l.code}</p>
                              <label>
                                Publish within 10 minutes after
                                <input
                                  required
                                  type="datetime-local"
                                  name="due"
                                />
                              </label>
                              <label>
                                <input
                                  type="checkbox"
                                  name="approved"
                                  required
                                />{" "}
                                I have permission to promote this excerpt and
                                approve this exact post.
                              </label>
                              <button
                                disabled={!report.connected.includes(l.channel)}
                              >
                                Schedule on {l.channel}
                              </button>
                            </form>
                          )}
                        </>
                      )}
                    {l.enabled === 1 && (
                      <div>
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                "Disable this link and cancel any queued post? Already sent posts remain online.",
                              )
                            )
                              void refresh({ action: "pause", code: l.code });
                          }}
                        >
                          Disable link
                        </button>
                      </div>
                    )}
                  </details>
                ))}
                <h3>Apple first-time downloads</h3>
                <p>
                  Lifetime totals from{" "}
                  <a href={apple} target="_blank" rel="noreferrer">
                    App Store Connect
                  </a>
                  . Enter the reported total once per campaign. A blank means
                  unreported. Allow at least 24 hours and five downloads.
                </p>
                {[...new Set(report.links.map((l) => l.campaign))].map((c) => {
                  const result = report.apple.find((x) => x.campaign === c);
                  return (
                    <details key={c}>
                      <summary>
                        {c} ·{" "}
                        {result
                          ? result.downloads + " through " + result.through
                          : "Unreported"}
                      </summary>
                      <p>
                        {report.links
                          .filter((l) => l.campaign === c)
                          .map((l) => l.code)
                          .join(", ")}
                      </p>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = new FormData(e.currentTarget);
                          void refresh({
                            action: "apple",
                            code: report.links.find((l) => l.campaign === c)
                              ?.code,
                            downloads: Number(form.get("downloads")),
                            through: form.get("through"),
                          });
                        }}
                      >
                        <label>
                          Lifetime first-time downloads
                          <input
                            required
                            name="downloads"
                            type="number"
                            min="0"
                          />
                        </label>
                        <label>
                          Through UTC date
                          <input required name="through" type="date" />
                        </label>
                        <button>Save Apple total</button>
                      </form>
                    </details>
                  );
                })}
              </>
            )}
          </fieldset>
        </section>
      )}
    </Card>
  );
}
