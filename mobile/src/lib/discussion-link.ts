// Shared discussion links identify an approved discussion without copying
// the post, comments or other members' details into the URL.
export function discussionLink(id: string) {
  return "https://grace-gather.findflockie.workers.dev/discussion?topic=" + encodeURIComponent(id);
}

export function isDiscussionId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
