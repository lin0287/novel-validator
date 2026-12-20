import { describe, expect, it } from "vitest";
import { checkTraitConflict } from "./trait-conflict.js";
import type { Project, Character, Moment } from "../types.js";

// ---------------------------------------------------------------------------
// Minimal project factory helpers
// ---------------------------------------------------------------------------

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj-test",
    title: "Test",
    characters: [],
    locations: [{ id: "loc-a", name: "Location A" }],
    items: [],
    routes: [],
    chapters: [],
    calendar: {
      monthNames: ["Month"],
      daysPerMonth: [30],
      minutesPerDay: 1440,
    },
    ...overrides,
  };
}

function makeChar(id: string, name: string, extra: Partial<Character> = {}): Character {
  return { id, name, ...extra };
}

function makeMoment(id: string, worldTime: number, extra: Partial<Moment> = {}): Moment {
  return {
    id,
    sceneId: "sc-1",
    worldTime,
    locationId: "loc-a",
    characterIds: [],
    ...extra,
  };
}

function wrapInScene(moments: Moment[], sceneId = "sc-1"): Project["chapters"] {
  return [
    {
      id: "ch-1",
      projectId: "proj-test",
      order: 1,
      scenes: [{ id: sceneId, chapterId: "ch-1", order: 1, moments }],
    },
  ];
}

// ---------------------------------------------------------------------------
// Impossible-action checks
// ---------------------------------------------------------------------------

describe("checkTraitConflict – impossible actions", () => {
  it("returns no issues when a character satisfies the verb requirement", () => {
    const char = makeChar("c1", "Ada", {
      traits: [{ id: "t1", category: "body", key: "right-arm", value: "functional" }],
    });
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [{ characterId: "c1", verb: "writes" }],
    });
    const project = makeProject({
      characters: [char],
      chapters: wrapInScene([moment]),
    });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });

  it("flags an error when the only functional arm is no longer active", () => {
    const char = makeChar("c1", "Ada", {
      traits: [
        { id: "t1", category: "body", key: "right-arm", value: "missing" },
        { id: "t2", category: "body", key: "left-arm", value: "functional", validUntil: 50 },
        { id: "t3", category: "body", key: "left-arm", value: "missing", validFrom: 50 },
      ],
    });
    // Moment at wt=50 records the TraitChange (suppresses the appearance-contradiction warning).
    const changeM = makeMoment("m0", 50, {
      traitChanges: [{ traitId: "t3", characterId: "c1", kind: "gains" }],
    });
    // Action happens at world time 100, after left-arm became missing at 50.
    const actionM = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [{ characterId: "c1", verb: "writes" }],
    });
    const project = makeProject({
      characters: [char],
      chapters: wrapInScene([changeM, actionM]),
    });
    const issues = checkTraitConflict(project);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.rule).toBe("trait-conflict");
    expect(issues[0]!.severity).toBe("error");
    expect(issues[0]!.message).toContain("Ada");
    expect(issues[0]!.message).toContain("writes");
    expect(issues[0]!.message).toContain("Year 0, 1 Month, 01:40");
    expect(issues[0]!.message).not.toContain("world time");
  });

  it("skips the check when no relevant trait key is tracked for the character", () => {
    // Character has no arm traits at all — we cannot infer they can't write.
    const char = makeChar("c1", "Ada", {
      traits: [{ id: "t1", category: "appearance", key: "hair-colour", value: "black" }],
    });
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [{ characterId: "c1", verb: "writes" }],
    });
    const project = makeProject({
      characters: [char],
      chapters: wrapInScene([moment]),
    });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });

  it("skips the check for unknown verbs not in the built-in table", () => {
    const char = makeChar("c1", "Ada", {
      traits: [{ id: "t1", category: "body", key: "right-arm", value: "missing" }],
    });
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [{ characterId: "c1", verb: "unknown-verb" }],
    });
    const project = makeProject({
      characters: [char],
      chapters: wrapInScene([moment]),
    });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });

  it("uses a custom verb from Project.customVerbRequirements", () => {
    const char = makeChar("c1", "Ada", {
      traits: [{ id: "t1", category: "ability", key: "night-vision", value: "active" }],
    });
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      // "scouts-in-dark" requires night-vision:active, but Ada's trait has wrong value
      actions: [{ characterId: "c1", verb: "scouts-in-dark" }],
    });
    const project = makeProject({
      characters: [
        makeChar("c1", "Ada", {
          traits: [{ id: "t1", category: "ability", key: "night-vision", value: "inactive" }],
        }),
      ],
      chapters: wrapInScene([moment]),
      customVerbRequirements: {
        "scouts-in-dark": { needsOneOf: [{ key: "night-vision", value: "active" }] },
      },
    });
    const issues = checkTraitConflict(project);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain("scouts-in-dark");
  });

  it("satisfies OR requirement with the second alternative", () => {
    // right-arm missing, left-arm functional → can write
    const char = makeChar("c1", "Ada", {
      traits: [
        { id: "t1", category: "body", key: "right-arm", value: "missing" },
        { id: "t2", category: "body", key: "left-arm", value: "functional" },
      ],
    });
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [{ characterId: "c1", verb: "writes" }],
    });
    const project = makeProject({ characters: [char], chapters: wrapInScene([moment]) });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });
});

describe("checkTraitConflict – action requirements", () => {
  const armless = () =>
    makeChar("c1", "Ada", {
      traits: [
        { id: "t1", category: "body", key: "right-arm", value: "missing" },
        { id: "t2", category: "body", key: "left-arm", value: "missing" },
        { id: "t3", category: "body", key: "voice", value: "functional" },
      ],
    });

  it("uses an action's own requirements instead of the verb table", () => {
    // "writes" would fail from the table, but this action is dictated aloud.
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [
        {
          characterId: "c1",
          verb: "writes",
          requirements: { needsOneOf: [{ key: "voice", value: "functional" }] },
        },
      ],
    });
    const project = makeProject({ characters: [armless()], chapters: wrapInScene([moment]) });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });

  it("flags an action whose own requirements are not met, even for an unknown verb", () => {
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [
        {
          characterId: "c1",
          verb: "juggles",
          requirements: { needsOneOf: [{ key: "left-arm", value: "functional" }] },
        },
      ],
    });
    const project = makeProject({ characters: [armless()], chapters: wrapInScene([moment]) });
    const issues = checkTraitConflict(project);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain("juggles");
  });

  it("lets a project entry override a built-in verb", () => {
    const moment = makeMoment("m1", 100, {
      characterIds: ["c1"],
      actions: [{ characterId: "c1", verb: "writes" }],
    });
    const project = makeProject({
      characters: [armless()],
      chapters: wrapInScene([moment]),
      customVerbRequirements: { writes: { needsOneOf: [{ key: "voice", value: "functional" }] } },
    });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });
});

describe("checkTraitConflict – sample story", () => {
  it("catches both planted trait mistakes", async () => {
    const { readFileSync } = await import("node:fs");
    const sample = JSON.parse(
      readFileSync(new URL("../../data/sample-story.json", import.meta.url), "utf-8"),
    ) as Project;
    const issues = checkTraitConflict(sample);
    expect(issues).toHaveLength(2);
    const daron = issues.find((i) => i.characterId === "char-daron");
    expect(daron?.severity).toBe("error");
    expect(daron?.sceneIds).toEqual(["sc-07"]);
    const lyra = issues.find((i) => i.characterId === "char-lyra");
    expect(lyra?.severity).toBe("warning");
    expect(lyra?.message).toContain("hair-colour");
  });
});

// ---------------------------------------------------------------------------
// Appearance-contradiction checks
// ---------------------------------------------------------------------------

describe("checkTraitConflict – appearance contradictions", () => {
  it("returns no issues when a single trait key has no overlap", () => {
    const char = makeChar("c1", "Lyra", {
      traits: [{ id: "t1", category: "appearance", key: "hair-colour", value: "black" }],
    });
    const project = makeProject({ characters: [char], chapters: [] });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });

  it("flags error when two same-key traits have overlapping windows", () => {
    // Both active at time 50: first has no validUntil
    const char = makeChar("c1", "Lyra", {
      traits: [
        { id: "t1", category: "appearance", key: "hair-colour", value: "black" },
        { id: "t2", category: "appearance", key: "hair-colour", value: "blonde", validFrom: 100 },
      ],
    });
    const project = makeProject({ characters: [char], chapters: [] });
    const issues = checkTraitConflict(project);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.severity).toBe("error");
    expect(issues[0]!.message).toContain("hair-colour");
    expect(issues[0]!.message).toContain("black");
    expect(issues[0]!.message).toContain("blonde");
  });

  it("flags error for explicitly overlapping windows (curEnd > nxtStart)", () => {
    const char = makeChar("c1", "Lyra", {
      traits: [
        { id: "t1", category: "appearance", key: "hair-colour", value: "black", validUntil: 200 },
        { id: "t2", category: "appearance", key: "hair-colour", value: "blonde", validFrom: 100 },
      ],
    });
    const project = makeProject({ characters: [char], chapters: [] });
    const issues = checkTraitConflict(project);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.severity).toBe("error");
  });

  it("flags warning for adjacent windows with no trait-change event", () => {
    // black ends at 500, blonde begins at 500, but no TraitChange event at 500
    const char = makeChar("c1", "Lyra", {
      traits: [
        { id: "t1", category: "appearance", key: "hair-colour", value: "black", validUntil: 500 },
        { id: "t2", category: "appearance", key: "hair-colour", value: "blonde", validFrom: 500 },
      ],
    });
    const project = makeProject({ characters: [char], chapters: [] });
    const issues = checkTraitConflict(project);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.severity).toBe("warning");
    expect(issues[0]!.message).toContain("trait-change event");
    expect(issues[0]!.message).not.toContain("world time");
  });

  it("suppresses warning when a trait-change event exists at the boundary", () => {
    const char = makeChar("c1", "Lyra", {
      traits: [
        { id: "t1", category: "appearance", key: "hair-colour", value: "black", validUntil: 500 },
        { id: "t2", category: "appearance", key: "hair-colour", value: "blonde", validFrom: 500 },
      ],
    });
    const moment = makeMoment("m1", 500, {
      traitChanges: [{ traitId: "t2", characterId: "c1", kind: "gains" }],
    });
    const project = makeProject({
      characters: [char],
      chapters: wrapInScene([moment]),
    });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });

  it("does not flag a gap between windows as an error", () => {
    // black ends at 300, blonde begins at 600 — gap window, no overlap, no adjacency
    const char = makeChar("c1", "Lyra", {
      traits: [
        { id: "t1", category: "appearance", key: "hair-colour", value: "black", validUntil: 300 },
        { id: "t2", category: "appearance", key: "hair-colour", value: "blonde", validFrom: 600 },
      ],
    });
    const project = makeProject({ characters: [char], chapters: [] });
    expect(checkTraitConflict(project)).toHaveLength(0);
  });
});
