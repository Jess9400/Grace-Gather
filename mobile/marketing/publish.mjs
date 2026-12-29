// No periodic reposts. Only explicit, time-bound admin approvals enter the queue.
// Meta Business Suite and the public profile use different IDs for the same Page.
// Only the authenticated Page ID is used as the Graph API publishing target.
const pageIDs = new Set(["1455484030992614", "61597843364021"]);
export function connected(env, channel) {
  if (channel === "facebook")
    return !!(env.FB_PAGE_TOKEN && pageIDs.has(env.FB_PAGE_ID));
  if (channel === "threads") return !!env.THREADS_TOKEN;
  return false;
}
// Store only a small, non-sensitive diagnostic code. Never record provider messages.
class Failure extends Error {}
async function checked(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = Number.isInteger(data?.error?.code) ? data.error.code : 0;
    throw new Failure(`http_${response.status}_meta_${code}`);
  }
  return data;
}

export async function verifyBrand(env, channel) {
  if (!connected(env, channel)) throw new Failure("unconfigured");
  const fb = channel === "facebook";
  const url = fb
    ? "https://graph.facebook.com/v25.0/me?fields=id"
    : "https://graph.threads.net/v1.0/me?fields=id,username";
  const account = await checked(
    await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + (fb ? env.FB_PAGE_TOKEN : env.THREADS_TOKEN),
      },
    }),
  );
  if (
    !/^\d+$/.test(account?.id) ||
    (fb
      ? !pageIDs.has(account.id)
      : account.username !== "graceandgather.app" ||
        (env.THREADS_USER_ID && account.id !== env.THREADS_USER_ID))
  )
    throw new Failure("account_mismatch");
  return account.id;
}
async function send(endpoint, token, params) {
  // Meta may publish successfully before returning the ID for a link post.
  // Give the response time, but never repeat an ambiguous POST.
  const signal = AbortSignal.timeout(60000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      signal,
      headers: { Authorization: "Bearer " + token },
      body: new URLSearchParams(params),
    });
    const { id } = await checked(response);
    if (!/^[\d_]+$/.test(String(id))) throw new Failure("missing_publish_id");
    return id;
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure(
      signal.aborted || error?.name === "TimeoutError"
        ? "post_timeout"
        : "post_network_error",
    );
  }
}
export async function publish(env, job) {
  const link = "https://app.graceandgather.online/s/" + job.code;
  const account = await verifyBrand(env, job.channel);
  if (job.channel === "facebook")
    return send(
      "https://graph.facebook.com/v25.0/" + account + "/feed",
      env.FB_PAGE_TOKEN,
      { message: job.copy, link },
    );
  const base = "https://graph.threads.net/v1.0/" + account;
  const creation_id = await send(base + "/threads", env.THREADS_TOKEN, {
    media_type: "TEXT",
    text: job.copy,
    link_attachment: link,
  });
  // Link previews may still be processing when the create request returns.
  // Poll the same container. Never blindly retry a publishing request.
  await waitForContainer(creation_id, env.THREADS_TOKEN);
  return send(base + "/threads_publish", env.THREADS_TOKEN, { creation_id });
}
export async function waitForContainer(
  id,
  token,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  for (const delay of [0, 3000, 5000, 8000, 12000]) {
    if (delay) await sleep(delay);
    const result = await checked(
      await fetch("https://graph.threads.net/v1.0/" + id + "?fields=status", {
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
        headers: { Authorization: "Bearer " + token },
      }),
    );
    if (result.status === "FINISHED") return;
    if (result.status !== "IN_PROGRESS")
      throw new Failure("container_not_publishable");
  }
  throw new Failure("container_timeout");
}
export async function dispatch(env, visible) {
  const db = env.MARKETING;
  if (!db) return;
  // Operations may request an identity check without creating a post.
  const probes = await db
    .prepare(
      "SELECT channel,code FROM publisher_checks WHERE status='requested' LIMIT 2",
    )
    .all();
  for (const { channel, code } of probes.results) {
    let status = "verified";
    try {
      await verifyBrand(env, channel);
    } catch (error) {
      status = error instanceof Failure ? error.message : "unknown";
    }
    await db
      .prepare(
        "UPDATE publisher_checks SET status=?,updated=unixepoch() WHERE code=? AND status='requested'",
      )
      .bind(status, code)
      .run();
  }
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
    let remote = null,
      diagnostic = "ok";
    try {
      if (job.topic && !(await visible(job.topic)))
        throw new Failure("topic_unavailable");
      remote = await publish(env, job);
    } catch (error) {
      diagnostic = error instanceof Failure ? error.message : "unknown";
    }
    await db
      .prepare(
        "UPDATE jobs SET state=?,remote=?,updated=unixepoch() WHERE code=? AND state='sending'",
      )
      .bind(remote ? "sent" : "check", remote, job.code)
      .run();
    await db
      .prepare(
        "INSERT OR REPLACE INTO publisher_checks(channel,code,status) VALUES (?,?,?)",
      )
      .bind(job.channel, job.code, diagnostic)
      .run();
  }
}
