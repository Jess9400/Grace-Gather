
// The web build shares the verse as text instead (the picture needs the app).
export const canShareImage = false;
export async function shareCardImage(_card: unknown, _title: string) {
  throw new Error("share_image_unavailable");
}
