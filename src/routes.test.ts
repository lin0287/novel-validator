import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { Route } from "./types.js";
import { expandRows, groupRoutes, removeRoutesFor } from "./routes.js";
import { formatDurationShort, parseDuration } from "./world-time.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sample = JSON.parse(
  readFileSync(join(import.meta.dirname, "../data/sample-story.json"), "utf8"),
) as { routes: Route[] };

const cal = { monthNames: ["A"], daysPerMonth: [30], minutesPerDay: 1440 };

describe("groupRoutes", () => {
  it("pairs matching A→B and B→A into one two-way row", () => {
    const routes: Route[] = [
      { fromId: "a", toId: "b", travelTime: { foot: 60 } },
      { fromId: "b", toId: "a", travelTime: { foot: 60 } },
    ];
    expect(groupRoutes(routes)).toEqual([
      { fromId: "a", toId: "b", twoWay: true, travelTime: { foot: 60 } },
    ]);
  });

  it("keeps directions apart when their times differ", () => {
    const routes: Route[] = [
      { fromId: "a", toId: "b", travelTime: { ship: 60 } },
      { fromId: "b", toId: "a", travelTime: { ship: 120 } },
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
    const time = fc.option(fc.integer({ min: 1, max: 3000 }), { nil: undefined });
    const route = fc.record({
      fromId: loc,
      toId: loc,
      travelTime: fc.record({ foot: time, horse: time, ship: time }),
    });
    const key = (r: Route) => JSON.stringify([r.fromId, r.toId, r.travelTime.foot, r.travelTime.horse, r.travelTime.ship]);
    fc.assert(
      fc.property(fc.array(route, { maxLength: 8 }), (routes) => {
        const back = expandRows(groupRoutes(routes as Route[]));
        expect(back.map(key).sort()).toEqual((routes as Route[]).map(key).sort());
      }),
    );
  });
});

describe("removeRoutesFor", () => {
  it("drops routes touching the location", () => {
    const routes: Route[] = [
      { fromId: "a", toId: "b", travelTime: { foot: 1 } },
      { fromId: "b", toId: "c", travelTime: { foot: 1 } },
    ];
    expect(removeRoutesFor(routes, "a")).toEqual([routes[1]]);
  });
});

describe("parseDuration / formatDurationShort", () => {
  it("reads days, hours and minutes", () => {
    expect(parseDuration("2d 6h 30m", cal)).toBe(2 * 1440 + 6 * 60 + 30);
    expect(parseDuration("90m", cal)).toBe(90);
    expect(parseDuration("1.5h", cal)).toBe(90);
    expect(parseDuration("6", cal)).toBe(360);
  });

  it("uses the calendar's day length", () => {
    expect(parseDuration("1d", { ...cal, minutesPerDay: 1200 })).toBe(1200);
  });

  it("rejects empty or unreadable input", () => {
    expect(parseDuration("", cal)).toBeNull();
    expect(parseDuration("soon", cal)).toBeNull();
    expect(parseDuration("3 weeks", cal)).toBeNull();
  });

  it("formats compactly and parses back", () => {
    expect(formatDurationShort(360, cal)).toBe("6h");
    expect(formatDurationShort(0, cal)).toBe("0m");
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), (m) => {
        expect(parseDuration(formatDurationShort(m, cal), cal)).toBe(m);
      }),
    );
  });
});
