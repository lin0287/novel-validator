import type { Character, CharacterId, Project, Trait, WorldTime } from "../types.js";
import type { Issue } from "./issue.js";
import { formatWorldTime } from "../world-time.js";
import { resolveVerbTable, type VerbRequirement } from "./verb-requirements.js";

/** Returns traits on a character that are active at the given world time. */
function activeTraits(char: Character, worldTime: WorldTime): Trait[] {
  return (char.traits ?? []).filter(
    (t) =>
      (t.validFrom === undefined || t.validFrom <= worldTime) &&
      (t.validUntil === undefined || t.validUntil > worldTime),
  );
}

/**
 * Flag actions whose verb requirements cannot be satisfied by the performing
 * character's traits at that moment's world time.
 *
 * Only fires when at least one required-key is explicitly tracked for the
 * character (otherwise there is no information to check against).
 */
function checkImpossibleActions(
  project: Project,
  allVerbs: Record<string, VerbRequirement>,
): Issue[] {
  const issues: Issue[] = [];
  const charMap = new Map<CharacterId, Character>(
    project.characters.map((c) => [c.id, c]),
  );

  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      for (const moment of scene.moments) {
        for (const action of moment.actions ?? []) {
          const char = charMap.get(action.characterId);
          if (!char) continue;

          // Per-action requirements win over the verb table.
          const req = action.requirements ?? allVerbs[action.verb];
          if (!req || req.needsOneOf.length === 0) continue;

          // Only check when the character has at least one relevant key tracked.
          const anyKeyTracked = req.needsOneOf.some((r) =>
            (char.traits ?? []).some((t) => t.key === r.key),
          );
          if (!anyKeyTracked) continue;

          const active = activeTraits(char, moment.worldTime);
          const activeByKey = new Map(active.map((t) => [t.key, t.value]));

          const satisfied = req.needsOneOf.some(
            (r) => activeByKey.get(r.key) === r.value,
          );

          if (!satisfied) {
            const unmet = req.needsOneOf
              .map((r) => `${r.key}:${r.value}`)
              .join(" or ");
            issues.push({
              rule: "trait-conflict",
              severity: "error",
              message: `${char.name} cannot "${action.verb}" — needs ${unmet} but none are active at ${formatWorldTime(moment.worldTime, project.calendar)}`,
              characterId: char.id,
              sceneIds: [scene.id],
              momentIds: [moment.id],
            });
          }
        }
      }
    }
  }

  return issues;
}

/**
 * Flag trait-history contradictions for each character:
 * - Two traits with the same key whose validity windows overlap → error.
 * - Adjacent windows (one ends at X, next starts at X) with no TraitChange
 *   event recorded at world time X → warning.
 */
function checkAppearanceContradictions(project: Project): Issue[] {
  const issues: Issue[] = [];

  // Collect all TraitChange events: "charId|traitKey|worldTime"
  const changeEvents = new Set<string>();
  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      for (const moment of scene.moments) {
        for (const tc of moment.traitChanges ?? []) {
          const char = project.characters.find((c) => c.id === tc.characterId);
          if (!char) continue;
          const trait = (char.traits ?? []).find((t) => t.id === tc.traitId);
          if (!trait) continue;
          changeEvents.add(`${tc.characterId}|${trait.key}|${moment.worldTime}`);
        }
      }
    }
  }

  for (const char of project.characters) {
    if (!char.traits?.length) continue;

    // Group by key.
    const byKey = new Map<string, Trait[]>();
    for (const t of char.traits) {
      const group = byKey.get(t.key) ?? [];
      group.push(t);
      byKey.set(t.key, group);
    }

    for (const [key, keyTraits] of byKey) {
      if (keyTraits.length < 2) continue;

      const sorted = [...keyTraits].sort(
        (a, b) => (a.validFrom ?? 0) - (b.validFrom ?? 0),
      );

      for (let i = 0; i < sorted.length - 1; i++) {
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        const cur = sorted[i]!;
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        const nxt = sorted[i + 1]!;
        const curEnd = cur.validUntil;
        const nxtStart = nxt.validFrom ?? 0;

        if (curEnd === undefined) {
          // cur has no end — it overlaps with nxt.
          issues.push({
            rule: "trait-conflict",
            severity: "error",
            message: `${char.name} has conflicting "${key}" traits: "${cur.value}" has no end date but "${nxt.value}" is also recorded from ${formatWorldTime(nxtStart, project.calendar)}`,
            characterId: char.id,
            sceneIds: [],
            momentIds: [],
          });
          continue;
        }

        if (curEnd > nxtStart) {
          issues.push({
            rule: "trait-conflict",
            severity: "error",
            message: `${char.name} has overlapping "${key}" traits: "${cur.value}" (ends ${formatWorldTime(curEnd, project.calendar)}) and "${nxt.value}" (starts ${formatWorldTime(nxtStart, project.calendar)}) are simultaneously active`,
            characterId: char.id,
            sceneIds: [],
            momentIds: [],
          });
        } else if (curEnd === nxtStart) {
          // Adjacent — needs a TraitChange event at the boundary.
          if (!changeEvents.has(`${char.id}|${key}|${curEnd}`)) {
            issues.push({
              rule: "trait-conflict",
              severity: "warning",
              message: `${char.name}'s "${key}" changes from "${cur.value}" to "${nxt.value}" at ${formatWorldTime(curEnd, project.calendar)} but no trait-change event records this transition`,
              characterId: char.id,
              sceneIds: [],
              momentIds: [],
            });
          }
        }
        // Gap between curEnd and nxtStart: not flagged — the author may intentionally
        // leave the trait undefined for that window.
      }
    }
  }

  return issues;
}

/**
 * Run both trait-conflict sub-checks.
 * Pass `customVerbs` (from Project.customVerbRequirements) to extend the
 * built-in verb table without modifying it.
 */
export function checkTraitConflict(project: Project): Issue[] {
  const allVerbs = resolveVerbTable(project);

  return [
    ...checkImpossibleActions(project, allVerbs),
    ...checkAppearanceContradictions(project),
  ];
}
