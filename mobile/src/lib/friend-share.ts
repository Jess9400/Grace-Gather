/** iOS can share the link as a URL, without repeating a long raw URL in text. */
export function friendShareContent(
  platform: string,
  message: string,
  url: string,
) {
  return platform === "ios"
    ? { message, url }
    : { message: `${message}\n${url}` };
}
