// Both discussion endpoints return oldest-first pages, starting at the
// newest page. Fetch the previous pages in order, stopping on navigation.
export async function readCommentPages<T extends { id: string }>(
  cursor: string | null,
  load: (
    before: string,
  ) => Promise<{ comments: T[]; nextCursor: string | null }>,
  active: () => boolean,
) {
  const pages: T[][] = [];
  const seen = new Set<string>();
  while (cursor && active()) {
    if (seen.has(cursor)) throw new Error("Repeated comment cursor");
    seen.add(cursor);
    const page = await load(cursor);
    pages.push(page.comments);
    cursor = page.nextCursor;
  }
  return pages.reverse().flat();
}
