export type StudyMessage = { role: "user" | "assistant"; content: string };
/** Keep the full supplied passage, never silently turn a chapter into one verse. */
export function studyMessages(
  context: string,
  question: string,
  history: StudyMessage[],
): StudyMessage[] {
  if (context.length > 18000 || question.trim().length > 1800)
    throw Error("passage_too_long");
  const chunks: StudyMessage[] = [];
  for (let i = 0; i < context.length; i += 5500)
    chunks.push({ role: "user", content: context.slice(i, i + 5500) });
  const ask: StudyMessage = {
    role: "user",
    content: `Question: ${question.trim()}`,
  };
  const recent = history
    .filter((message) => message.content.length <= 6000)
    .slice(-Math.max(0, 7 - chunks.length));
  while (
    recent.length &&
    recent.reduce((n, m) => n + m.content.length, 0) +
      context.length +
      ask.content.length >
      24000
  )
    recent.shift();
  return [...recent, ...chunks, ask];
}
