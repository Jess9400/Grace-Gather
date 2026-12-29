// No periodic reposts. Only explicit, time-bound admin approvals enter the queue.
export function connected(env, channel) {
  if (channel === "facebook")
    return !!(env.FB_PAGE_TOKEN && /^\d+$/.test(env.FB_PAGE_ID));
  if (channel === "threads")
    return !!(env.THREADS_TOKEN && /^\d+$/.test(env.THREADS_USER_ID));
  return false;
}
async function send(endpoint, token, params) {
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: "Bearer " + token },
    body: new URLSearchParams(params),
  });
  if (!response.ok) throw Error("Check publisher");
  const { id } = await response.json();
  if (!/^[\d_]+$/.test(String(id))) throw Error("Check publisher");
  return id;
}
export async function publish(env, job) {
  const link = "https://app.graceandgather.online/s/" + job.code;
  if (!connected(env, job.channel)) throw Error("Not connected");
  if (job.channel === "facebook")
    return send(
      "https://graph.facebook.com/v25.0/" + env.FB_PAGE_ID + "/feed",
      env.FB_PAGE_TOKEN,
      { message: job.copy, link },
    );
  const base = "https://graph.threads.net/v1.0/" + env.THREADS_USER_ID;
  const creation_id = await send(base + "/threads", env.THREADS_TOKEN, {
    media_type: "TEXT",
    text: job.copy,
    link_attachment: link,
  });
  return send(base + "/threads_publish", env.THREADS_TOKEN, { creation_id });
}
export async function dispatch(env, visible) {
  const db = env.MARKETING;
  if (!db) return;
  await db
    .prepare(
      "UPDATE jobs SET state='check' WHERE (state='sending' AND updated<unixepoch()-900) OR (state='queued' AND due<unixepoch()-3600)",
    )
    .run();
  const { results } = await db
    .prepare(
      "SELECT j.*,l.topic,l.channel FROM jobs j JOIN links l USING(code) WHERE l.enabled=1 AND j.state='queued' AND j.due<=unixepoch() ORDER BY due LIMIT 5",
    )
    .all();
  for (const job of results) {
    // Atomic claim. An ambiguous API result must never cause a duplicate post.
    const claim = await db
      .prepare(
        "UPDATE jobs SET state='sending',updated=unixepoch() WHERE code=? AND state='queued' AND EXISTS(SELECT 1 FROM links WHERE code=? AND enabled=1)",
      )
      .bind(job.code, job.code)
      .run();
    if (!claim.meta.changes) continue;
    let remote = null;
    try {
      if (job.topic && !(await visible(job.topic))) throw Error("Unavailable");
      remote = await publish(env, job);
    } catch {
      /* No tokens, post copy or API bodies in logs. */
    }
    await db
      .prepare(
        "UPDATE jobs SET state=?,remote=?,updated=unixepoch() WHERE code=? AND state='sending'",
      )
      .bind(remote ? "sent" : "check", remote, job.code)
      .run();
  }
}
