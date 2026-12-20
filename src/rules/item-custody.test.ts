import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkItemCustody } from "./item-custody.js";
import type { Character, Item, ItemEvent, Moment, Project, Scene } from "../types.js";

const storyPath = join(import.meta.dirname, "../../data/sample-story.json");
const story = JSON.parse(readFileSync(storyPath, "utf-8")) as Project;

// ---------------------------------------------------------------------------
// Minimal project factory helpers
// ---------------------------------------------------------------------------

const SWORD: Item = { id: "sword", name: "Sword", kind: "equipment", initialOwnerId: "ada" };
const ADA: Character = { id: "ada", name: "Ada" };
const BEN: Character = { id: "ben", name: "Ben" };

function makeMoment(id: string, worldTime: number, itemEvents: ItemEvent[]): Moment {
  return { id, sceneId: "", worldTime, locationId: "loc-a", characterIds: [], itemEvents };
}

function makeScene(id: string, order: number, moments: Moment[], extra: Partial<Scene> = {}): Scene {
  return {
    id,
    chapterId: "ch-1",
    order,
    moments: moments.map((m) => ({ ...m, sceneId: id })),
    ...extra,
  };
}

function makeProject(scenes: Scene[], items: Item[] = [SWORD]): Project {
  return {
    id: "proj-test",
    title: "Test",
    characters: [ADA, BEN],
    locations: [{ id: "loc-a", name: "Location A" }],
    items,
    routes: [],
    chapters: [{ id: "ch-1", projectId: "proj-test", order: 1, scenes }],
    calendar: { monthNames: ["Month"], daysPerMonth: [30], minutesPerDay: 1440 },
  };
}

/** One scene per event, each at its own world time, in reading order. */
function timeline(...steps: Array<[number, ItemEvent]>): Project {
  return makeProject(
    steps.map(([wt, ev], i) => makeScene(`sc-${i + 1}`, i + 1, [makeMoment(`m-${i + 1}`, wt, [ev])])),
  );
}

const used = (characterId?: string): ItemEvent =>
  characterId ? { kind: "used", itemId: "sword", characterId } : { kind: "used", itemId: "sword" };

// ---------------------------------------------------------------------------
// Sample story: planted mistake 4
// ---------------------------------------------------------------------------

describe("checkItemCustody – sample story", () => {
  it("finds exactly one issue", () => {
    expect(checkItemCustody(story)).toHaveLength(1);
  });

  it("flags Daron's Blade being used after it was destroyed", () => {
    const [issue] = checkItemCustody(story);
    expect(issue?.rule).toBe("item-custody");
    expect(issue?.severity).toBe("error");
    expect(issue?.itemId).toBe("item-daronsword");
    expect(issue?.message).toContain("Daron's Blade");
    expect(issue?.message).toContain("destroyed");
  });

  it("names the destruction (sc-04, mom-04-b) and the use (sc-10, mom-10-a)", () => {
    const [issue] = checkItemCustody(story);
    expect(issue?.sceneIds).toEqual(["sc-04", "sc-10"]);
    expect(issue?.momentIds).toEqual(["mom-04-b", "mom-10-a"]);
  });
});

// ---------------------------------------------------------------------------
// Destroyed and lost
// ---------------------------------------------------------------------------

describe("checkItemCustody – destroyed and lost items", () => {
  it("returns no issues for a project without item events", () => {
    expect(checkItemCustody(makeProject([makeScene("sc-1", 1, [makeMoment("m-1", 0, [])])]))).toEqual([]);
  });

  it("allows use before destruction", () => {
    const p = timeline([100, used("ada")], [200, { kind: "destroyed", itemId: "sword" }]);
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("flags every event after destruction, including acquiring it again", () => {
    const p = timeline(
      [100, { kind: "destroyed", itemId: "sword" }],
      [200, used()],
      [300, { kind: "acquired", itemId: "sword", characterId: "ben" }],
    );
    const issues = checkItemCustody(p);
    expect(issues).toHaveLength(2);
    expect(issues.every((i) => i.severity === "error")).toBe(true);
    expect(issues[1]?.message).toContain("acquired");
  });

  it("uses world time, not reading order (a later scene set earlier is fine)", () => {
    const p = timeline([500, { kind: "destroyed", itemId: "sword" }], [100, used("ada")]);
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("warns when a lost item is used without being found", () => {
    const p = timeline([100, { kind: "lost", itemId: "sword" }], [200, used("ada")]);
    const issues = checkItemCustody(p);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe("warning");
    expect(issues[0]?.message).toContain("lost");
    expect(issues[0]?.sceneIds).toEqual(["sc-1", "sc-2"]);
  });

  it("allows a lost item once an acquired event records it being found", () => {
    const p = timeline(
      [100, { kind: "lost", itemId: "sword" }],
      [200, { kind: "acquired", itemId: "sword", characterId: "ben" }],
      [300, used("ben")],
    );
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("flags an event later in the same moment as the destruction", () => {
    const p = makeProject([
      makeScene("sc-1", 1, [
        makeMoment("m-1", 100, [{ kind: "destroyed", itemId: "sword" }, used("ada")]),
      ]),
    ]);
    expect(checkItemCustody(p)).toHaveLength(1);
  });

  it("allows use earlier in the same moment as the destruction", () => {
    const p = makeProject([
      makeScene("sc-1", 1, [
        makeMoment("m-1", 100, [used("ada"), { kind: "destroyed", itemId: "sword" }]),
      ]),
    ]);
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("does not flag events at the same world time in different moments", () => {
    const p = timeline([100, { kind: "destroyed", itemId: "sword" }], [100, used("ada")]);
    expect(checkItemCustody(p)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Holder checks
// ---------------------------------------------------------------------------

describe("checkItemCustody – who holds the item", () => {
  it("warns when someone other than the initial owner uses it", () => {
    const issues = checkItemCustody(timeline([100, used("ben")]));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe("warning");
    expect(issues[0]?.characterId).toBe("ben");
    expect(issues[0]?.message).toBe(
      "Ben uses Sword at Year 0, 1 Month, 01:40 but Ada holds it",
    );
    expect(issues[0]?.sceneIds).toEqual(["sc-1"]);
  });

  it("follows a 'given' event to the new holder", () => {
    const p = timeline(
      [100, { kind: "given", itemId: "sword", characterId: "ada", targetCharacterId: "ben" }],
      [200, used("ben")],
      [300, used("ada")],
    );
    const issues = checkItemCustody(p);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.characterId).toBe("ada");
    expect(issues[0]?.sceneIds).toEqual(["sc-1", "sc-3"]);
  });

  it("warns when someone gives away an item they don't hold", () => {
    const p = timeline([100, { kind: "given", itemId: "sword", characterId: "ben", targetCharacterId: "ben" }]);
    const issues = checkItemCustody(p);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain("gives away");
  });

  it("treats 'acquired' as taking the item", () => {
    const p = timeline([100, { kind: "acquired", itemId: "sword", characterId: "ben" }], [200, used("ben")]);
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("skips the holder check when the event doesn't say who acts", () => {
    expect(checkItemCustody(timeline([100, used()]))).toEqual([]);
  });

  it("skips the holder check when nobody is known to hold the item", () => {
    const p = makeProject(
      [makeScene("sc-1", 1, [makeMoment("m-1", 100, [used("ben")])])],
      [{ id: "sword", name: "Sword", kind: "equipment" }],
    );
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("only reports destruction, not the holder, for a destroyed item", () => {
    const p = timeline([100, { kind: "destroyed", itemId: "sword" }], [200, used("ben")]);
    const issues = checkItemCustody(p);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe("error");
  });
});

// ---------------------------------------------------------------------------
// Flashback and dream scenes
// ---------------------------------------------------------------------------

describe("checkItemCustody – flashback and dream scenes", () => {
  it("ignores dream scenes entirely", () => {
    const p = makeProject([
      makeScene("sc-1", 1, [makeMoment("m-1", 100, [{ kind: "destroyed", itemId: "sword" }])], { dream: true }),
      makeScene("sc-2", 2, [makeMoment("m-2", 200, [used("ada")])]),
    ]);
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("does not flag events inside a flashback scene", () => {
    const p = makeProject([
      makeScene("sc-1", 1, [makeMoment("m-1", 100, [{ kind: "destroyed", itemId: "sword" }])]),
      makeScene("sc-2", 2, [makeMoment("m-2", 200, [used("ben")])], { flashback: true }),
    ]);
    expect(checkItemCustody(p)).toEqual([]);
  });

  it("still applies custody changes from flashback scenes", () => {
    const p = makeProject([
      makeScene("sc-1", 1, [makeMoment("m-1", 100, [{ kind: "destroyed", itemId: "sword" }])], { flashback: true }),
      makeScene("sc-2", 2, [makeMoment("m-2", 200, [used("ada")])]),
    ]);
    expect(checkItemCustody(p)).toHaveLength(1);
  });
});
