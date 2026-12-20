import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { Route } from "./types.js";
import { expandRows, groupRoutes, migrateLegacyRoute, removeRoutesFor } from "./routes.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sample = JSON.parse(
  readFileSync(join(import.meta.dirname, "../data/sample-story.json"), "utf8"),
) as { routes: Route[] };

describe("groupRoutes", () => {
  it("pairs matching A→B and B→A into one two-way row", () => {
    const routes: Route[] = [
      { fromId: "a", toId: "b", distance: 12 },
      { fromId: "b", toId: "a", distance: 12 },
    ];
    expect(groupRoutes(routes)).toEqual([{ fromId: "a", toId: "b", twoWay: true, distance: 12 }]);
  });

  it("keeps directions apart when their distances differ", () => {
    const routes: Route[] = [
      { fromId: "a", toId: "b", distance: 10 },
      { fromId: "b", toId: "a", distance: 20 },
    ];
    expect(groupRoutes(routes).map((r) => r.twoWay)).toEqual([false, false]);
  });

  it("groups the sample story into four two-way routes", () => {
    const rows = groupRoutes(sample.routes);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.twoWay)).toBe(true);
  });

  it("round-trips: expanding grouped rows gives the same set of routes", () => {
    const loc = fc.constantFrom("a", "b", "c");
    const route = fc.record({ fromId: loc, toId: loc, distance: fc.integer({ min: 0, max: 50 }) });
    const key = (r: Route) => JSON.stringify([r.fromId, r.toId, r.distance]);
    fc.assert(
      fc.property(fc.array(route, { maxLength: 8 }), (routes) => {
        const back = expandRows(groupRoutes(routes));
        expect(back.map(key).sort()).toEqual(routes.map(key).sort());
      }),
    );
  });
});

describe("removeRoutesFor", () => {
  it("drops routes touching the location", () => {
    const routes: Route[] = [
      { fromId: "a", toId: "b", distance: 1 },
      { fromId: "b", toId: "c", distance: 1 },
    ];
    expect(removeRoutesFor(routes, "a")).toEqual([routes[1]]);
  });
});

describe("migrateLegacyRoute", () => {
  it("keeps a route that already has a distance", () => {
    expect(migrateLegacyRoute({ fromId: "a", toId: "b", distance: 7 })).toEqual({ fromId: "a", toId: "b", distance: 7 });
  });

  it("converts old travel times, preferring horse, then foot, then ship", () => {
    const old = { fromId: "a", toId: "b", travelTime: { foot: 480, horse: 180 } };
    expect(migrateLegacyRoute(old).distance).toBe(30); // 3 h at 10 km/h
    expect(migrateLegacyRoute({ fromId: "a", toId: "b", travelTime: { foot: 120 } }).distance).toBe(10);
    expect(migrateLegacyRoute({ fromId: "a", toId: "b", travelTime: { ship: 60 } }).distance).toBe(20);
  });

  it("gives 0 (ignored by the check) when no times were set", () => {
    expect(migrateLegacyRoute({ fromId: "a", toId: "b", travelTime: {} }).distance).toBe(0);
  });
});
