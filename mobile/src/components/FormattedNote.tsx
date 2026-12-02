import { Text, type TextProps } from "react-native";
import { noteSegments } from "../lib/note-format";
export default function FormattedNote({
  body,
  formatting,
  ...props
}: TextProps & { body: string; formatting?: unknown }) {
  return (
    <Text {...props}>
      {noteSegments(body, formatting).map((segment, i) => (
        <Text
          key={i}
          style={{
            fontWeight: segment.styles.includes("bold") ? "700" : undefined,
            textDecorationLine: segment.styles.includes("underline")
              ? "underline"
              : undefined,
            backgroundColor: segment.styles.includes("highlight")
              ? "#D9B974"
              : undefined,
            color: segment.styles.includes("highlight") ? "#302C28" : undefined,
          }}
        >
          {segment.text}
        </Text>
      ))}
    </Text>
  );
}
