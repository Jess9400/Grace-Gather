import { journalChatReply } from './journal-chat-policy.js';

// Retry a malformed model envelope once. Never infer a missing safety flag or
// publish the first, unvalidated reflection. Provider/network errors propagate.
/** @param {(reason: string) => void} [omitted] */
export async function generateJournalChat(generate, input, catalog, omitted = () => {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(attempt);
    try {
      return journalChatReply(JSON.parse(raw), input, catalog, omitted);
    } catch (error) {
      if (attempt || !(error instanceof SyntaxError ||
        error instanceof Error && error.message === 'invalid_model_response')) throw error;
    }
  }
}
