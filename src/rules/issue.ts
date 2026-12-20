import type { CharacterId, ItemId, MomentId, SceneId } from "../types.js";

export type Severity = "error" | "warning";

export type RuleName =
  | "double-presence"
  | "impossible-travel"
  | "dead-or-gone"
  | "scene-time-order"
  | "trait-conflict"
  | "item-custody";

export interface Issue {
  rule: RuleName;
  severity: Severity;
  message: string;
  characterId?: CharacterId;
  itemId?: ItemId;
  sceneIds: SceneId[];
  momentIds: MomentId[];
  /** Suppressed by the author; survives re-checks. */
  dismissed?: boolean;
}
