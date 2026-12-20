import { useEffect, useState } from "react";
import type { VerbRequirement } from "@engine/types.js";

/** "right-arm:functional, left-arm:functional" <-> VerbRequirement */
export function formatRequirement(req: VerbRequirement | undefined): string {
  return (req?.needsOneOf ?? []).map((r) => `${r.key}:${r.value}`).join(", ");
}

export function parseRequirement(text: string): VerbRequirement {
  const needsOneOf = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf(":");
      return idx === -1
        ? { key: part, value: "functional" }
        : { key: part.slice(0, idx).trim(), value: part.slice(idx + 1).trim() };
    })
    .filter((r) => r.key && r.value);
  return { needsOneOf };
}

interface Props {
  value: VerbRequirement | undefined;
  placeholder?: string;
  className?: string;
  onCommit: (req: VerbRequirement) => void;
}

/**
 * Text box for an OR-list of trait requirements. Edits are kept as a draft and
 * parsed when the box loses focus, so half-typed entries are not thrown away.
 */
export default function RequirementInput({ value, placeholder, className, onCommit }: Props) {
  const formatted = formatRequirement(value);
  const [draft, setDraft] = useState(formatted);

  useEffect(() => {
    setDraft(formatted);
  }, [formatted]);

  return (
    <input
      type="text"
      className={className}
      value={draft}
      placeholder={placeholder ?? "key:value, key:value (any one)"}
      title="Any one of these traits must be active. Write key:value pairs separated by commas."
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onCommit(parseRequirement(draft))}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}
