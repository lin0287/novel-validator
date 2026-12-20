import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Project, Route } from "../types.js";
import {
  checkImpossibleTravel,
  DEFAULT_TRAVEL_SPEED,
  shortestDistance,
  travelMinutes,
  travelSpeedOf,
} from "./impossible-travel.js";

const storyPath = join(import.meta.dirname, "../../data/sample-story.json");
const story = JSON.parse(readFileSync(storyPath, "utf-8")) as Project;

describe("shortestDistance", () => {
  const routes: Route[] = story.routes;

  it("same location is 0", () => {
    expect(shortestDistance("loc-ashvale", "loc-ashvale", routes)).toBe(0);
  });

  it("direct route", () => {
    expect(shortestDistance("loc-ashvale", "loc-ridgepath", routes)).toBe(30);
  });

  it("two-hop path via Ridgepath: Ironport → Ashvale = 60 km", () => {
    expect(shortestDistance("loc-ironport", "loc-ashvale", routes)).toBe(60);
  });

  it("Ridgepath → Omel goes via Ironport (150 km), not Ashvale (270 km)", () => {
    expect(shortestDistance("loc-ridgepath", "loc-omel", routes)).toBe(150);
  });

  it("returns null for a location with no connecting routes", () => {
    const isolated = [...routes, { fromId: "loc-unknown", toId: "loc-ashvale", distance: 5 }];
    expect(shortestDistance("loc-ashvale", "loc-unknown", isolated)).toBeNull();
  });

  it("returns null when route list is empty", () => {
    expect(shortestDistance("loc-ashvale", "loc-ironport", [])).toBeNull();
  });

  it("ignores routes without a positive distance", () => {
    const unset: Route[] = [{ fromId: "loc-a", toId: "loc-b", distance: 0 }];
    expect(shortestDistance("loc-a", "loc-b", unset)).toBeNull();
  });

  it("returns null when only outgoing edges from 'from' exist but do not reach 'to'", () => {
    const dead: Route[] = [
      { fromId: "loc-a", toId: "loc-b", distance: 5 },
      { fromId: "loc-b", toId: "loc-c", distance: 5 },
    ];
    expect(shortestDistance("loc-a", "loc-d", dead)).toBeNull();
  });

  it("prefers multi-hop when it is shorter than a direct route", () => {
    const edged: Route[] = [
      { fromId: "loc-a", toId: "loc-b", distance: 100 },
      { fromId: "loc-a", toId: "loc-c", distance: 10 },
      { fromId: "loc-c", toId: "loc-b", distance: 10 },
    ];
    expect(shortestDistance("loc-a", "loc-b", edged)).toBe(20);
  });

  it("follows route direction", () => {
    const oneWay: Route[] = [{ fromId: "loc-a", toId: "loc-b", distance: 10 }];
    expect(shortestDistance("loc-b", "loc-a", oneWay)).toBeNull();
  });

  it("handles a cyclic route graph without looping forever", () => {
    const cyclic: Route[] = [
      { fromId: "loc-a", toId: "loc-b", distance: 5 },
      { fromId: "loc-b", toId: "loc-a", distance: 5 },
      { fromId: "loc-b", toId: "loc-c", distance: 10 },
    ];
    expect(shortestDistance("loc-a", "loc-c", cyclic)).toBe(15);
  });
});

describe("travel speed", () => {
  it("time is distance divided by speed, rounded up to the minute", () => {
    expect(travelMinutes(60, 10)).toBe(360);
    expect(travelMinutes(10, 7)).toBe(86); // 85.7 min
  });

  it("uses the default speed when a character has none or an invalid one", () => {
    expect(travelSpeedOf({ id: "c", name: "C" })).toBe(DEFAULT_TRAVEL_SPEED);
    expect(travelSpeedOf({ id: "c", name: "C", travelSpeed: 0 })).toBe(DEFAULT_TRAVEL_SPEED);
    expect(travelSpeedOf({ id: "c", name: "C", travelSpeed: 12 })).toBe(12);
  });
});

describe("checkImpossibleTravel", () => {
  it("finds exactly one issue in the sample story", () => {
    const issues = checkImpossibleTravel(story);
    expect(issues).toHaveLength(1);
  });

  it("flags Daron as the offending character", () => {
    const issues = checkImpossibleTravel(story);
    expect(issues[0]?.characterId).toBe("char-daron");
  });

  it("names the two scenes involved", () => {
    const issues = checkImpossibleTravel(story);
    const sceneIds = issues[0]?.sceneIds ?? [];
    expect(sceneIds).toContain("sc-07");
    expect(sceneIds).toContain("sc-09");
  });

  it("names the two moments involved", () => {
    const issues = checkImpossibleTravel(story);
    const momentIds = issues[0]?.momentIds ?? [];
    expect(momentIds).toContain("mom-07-a");
    expect(momentIds).toContain("mom-09-a");
  });

  it("severity is error", () => {
    const issues = checkImpossibleTravel(story);
    expect(issues[0]?.severity).toBe("error");
  });

  it("message includes gap, distance, minimum travel time and speed", () => {
    const issues = checkImpossibleTravel(story);
    const msg = issues[0]?.message ?? "";
    expect(msg).toContain("1 hour");
    expect(msg).toContain("60 km");
    expect(msg).toContain("6 hours");
    expect(msg).toContain("10 km/h");
  });

  it("a slower character needs longer for the same trip", () => {
    // Daron at 5 km/h needs 12 hours from Ashvale to Ironport (60 km)
    const slow: Project = {
      ...story,
      characters: story.characters.map((c) => (c.id === "char-daron" ? { ...c, travelSpeed: 5 } : c)),
      chapters: [
        {
          id: "ch-x",
          projectId: story.id,
          order: 1,
          scenes: [
            { id: "sc-x1", chapterId: "ch-x", order: 1, moments: [
              { id: "mom-x1", sceneId: "sc-x1", worldTime: 1000, locationId: "loc-ashvale", characterIds: ["char-daron"] },
            ] },
            { id: "sc-x2", chapterId: "ch-x", order: 2, moments: [
              { id: "mom-x2", sceneId: "sc-x2", worldTime: 1000 + 600, locationId: "loc-ironport", characterIds: ["char-daron"] },
            ] },
          ],
        },
      ],
    };
    const issues = checkImpossibleTravel(slow);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain("12 hours");
  });

  it("produces no issues for Lyra or Cress", () => {
    const issues = checkImpossibleTravel(story);
    expect(issues.filter((i) => i.characterId === "char-lyra")).toHaveLength(0);
    expect(issues.filter((i) => i.characterId === "char-cress")).toHaveLength(0);
  });

  it("returns no issues when travel times are sufficient", () => {
    const clean: Project = {
      ...story,
      chapters: [
        {
          id: "ch-x",
          projectId: story.id,
          order: 1,
          scenes: [
            {
              id: "sc-x1",
              chapterId: "ch-x",
              order: 1,
              moments: [
                {
                  id: "mom-x1",
                  sceneId: "sc-x1",
                  worldTime: 1000,
                  locationId: "loc-ashvale",
                  characterIds: ["char-daron"],
                },
              ],
            },
            {
              id: "sc-x2",
              chapterId: "ch-x",
              order: 2,
              moments: [
                {
                  id: "mom-x2",
                  sceneId: "sc-x2",
                  // 360 min gap exactly meets the Ashvale→Ironport minimum
                  worldTime: 1360,
                  locationId: "loc-ironport",
                  characterIds: ["char-daron"],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(checkImpossibleTravel(clean)).toHaveLength(0);
  });

  it("flags when gap is one minute less than the minimum route", () => {
    // Ashvale→Ironport minimum is 360 min. Gap of 359 should flag.
    const tooFast: Project = {
      ...story,
      chapters: [
        {
          id: "ch-x",
          projectId: story.id,
          order: 1,
          scenes: [
            {
              id: "sc-x1",
              chapterId: "ch-x",
              order: 1,
              moments: [
                {
                  id: "mom-x1",
                  sceneId: "sc-x1",
                  worldTime: 1000,
                  locationId: "loc-ashvale",
                  characterIds: ["char-daron"],
                },
              ],
            },
            {
              id: "sc-x2",
              chapterId: "ch-x",
              order: 2,
              moments: [
                {
                  id: "mom-x2",
                  sceneId: "sc-x2",
                  worldTime: 1359, // 359 min gap — one short
                  locationId: "loc-ironport",
                  characterIds: ["char-daron"],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(checkImpossibleTravel(tooFast)).toHaveLength(1);
  });

  it("returns no issues when there are no routes defined", () => {
    const noRoutes: Project = {
      ...story,
      routes: [], // remove all routes
      chapters: [
        {
          id: "ch-x",
          projectId: story.id,
          order: 1,
          scenes: [
            {
              id: "sc-x1",
              chapterId: "ch-x",
              order: 1,
              moments: [
                {
                  id: "mom-x1",
                  sceneId: "sc-x1",
                  worldTime: 1000,
                  locationId: "loc-ashvale",
                  characterIds: ["char-daron"],
                },
              ],
            },
            {
              id: "sc-x2",
              chapterId: "ch-x",
              order: 2,
              moments: [
                {
                  id: "mom-x2",
                  sceneId: "sc-x2",
                  worldTime: 1001, // near-instant travel, but no routes to compare against
                  locationId: "loc-ironport",
                  characterIds: ["char-daron"],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(checkImpossibleTravel(noRoutes)).toHaveLength(0);
  });

  it("returns no issues for a character with only one appearance", () => {
    const singleAppearance: Project = {
      ...story,
      chapters: [
        {
          id: "ch-x",
          projectId: story.id,
          order: 1,
          scenes: [
            {
              id: "sc-x1",
              chapterId: "ch-x",
              order: 1,
              moments: [
                {
                  id: "mom-x1",
                  sceneId: "sc-x1",
                  worldTime: 1000,
                  locationId: "loc-ashvale",
                  characterIds: ["char-daron"],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(checkImpossibleTravel(singleAppearance)).toHaveLength(0);
  });

  it("skips consecutive appearances in the same location", () => {
    const sameLocation: Project = {
      ...story,
      chapters: [
        {
          id: "ch-x",
          projectId: story.id,
          order: 1,
          scenes: [
            {
              id: "sc-x1",
              chapterId: "ch-x",
              order: 1,
              moments: [
                {
                  id: "mom-x1",
                  sceneId: "sc-x1",
                  worldTime: 1000,
                  locationId: "loc-ashvale",
                  characterIds: ["char-daron"],
                },
              ],
            },
            {
              id: "sc-x2",
              chapterId: "ch-x",
              order: 2,
              moments: [
                {
                  id: "mom-x2",
                  sceneId: "sc-x2",
                  worldTime: 1001, // near-instant but same location
                  locationId: "loc-ashvale",
                  characterIds: ["char-daron"],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(checkImpossibleTravel(sameLocation)).toHaveLength(0);
  });

  it("returns no issues for empty project", () => {
    expect(checkImpossibleTravel({ ...story, chapters: [] })).toHaveLength(0);
  });
});
