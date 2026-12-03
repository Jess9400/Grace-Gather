import { requireUser } from "./backend";
import type { ReadingVerse } from "./bible";
export type StudyMarkKind = "saved" | "highlight";
export type StudyMark = {
  id: string;
  kind: StudyMarkKind;
  verse: string;
  reference: string;
  body: string;
  edition: string;
  created_at: string;
  updated_at: string;
};
export async function studyMarks<T>(
  action: string,
  data: Record<string, unknown> = {},
): Promise<T> {
  const { client } = await requireUser();
  const { data: value, error } = await client.rpc("study_passage_marks", {
    p_action: action,
    p_data: data,
  });
  if (error) throw error;
  return value as T;
}
export function saveStudyMark(verse: ReadingVerse, kind: StudyMarkKind) {
  return studyMarks<StudyMark>("save", {
    kind,
    verse: verse.id,
    reference: verse.reference,
    body: verse.text,
    edition: verse.editionName,
  });
}
