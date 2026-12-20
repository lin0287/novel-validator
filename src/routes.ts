import type { LocationId, Route } from "./types.js";

/**
 * How the Routes page shows a route. Routes are stored directed; a two-way row
 * stands for A→B plus B→A with the same distance.
 */
export interface RouteRow {
  fromId: LocationId;
  toId: LocationId;
  twoWay: boolean;
  distance: number;
}

/** Pair each A→B route with a matching B→A route (same distance) into one two-way row. */
export function groupRoutes(routes: Route[]): RouteRow[] {
  const used = new Set<number>();
  const rows: RouteRow[] = [];
  routes.forEach((r, i) => {
    if (used.has(i)) return;
    used.add(i);
    const back = routes.findIndex(
      (o, j) =>
        !used.has(j) &&
        o.fromId === r.toId &&
        o.toId === r.fromId &&
        r.fromId !== r.toId &&
        o.distance === r.distance,
    );
    if (back >= 0) used.add(back);
    rows.push({ fromId: r.fromId, toId: r.toId, twoWay: back >= 0, distance: r.distance });
  });
  return rows;
}

/** Turn rows back into the directed routes the rules engine reads. */
export function expandRows(rows: RouteRow[]): Route[] {
  return rows.flatMap((row) => {
    const there: Route = { fromId: row.fromId, toId: row.toId, distance: row.distance };
    if (!row.twoWay) return [there];
    return [there, { fromId: row.toId, toId: row.fromId, distance: row.distance }];
  });
}

/** Drop every route that starts or ends at the given location. */
export function removeRoutesFor(routes: Route[], locationId: LocationId): Route[] {
  return routes.filter((r) => r.fromId !== locationId && r.toId !== locationId);
}

/** Rough km/h per old travel mode, used only to convert old saved routes. */
const LEGACY_SPEED = { horse: 10, foot: 5, ship: 20 } as const;

/**
 * Convert a route saved before routes had distances (minutes per travel mode)
 * into a distance. Uses the horse time if there is one, then foot, then ship.
 */
export function migrateLegacyRoute(route: unknown): Route {
  const r = route as {
    fromId: LocationId;
    toId: LocationId;
    distance?: number;
    travelTime?: Partial<Record<keyof typeof LEGACY_SPEED, number>>;
  };
  if (typeof r.distance === "number") return { fromId: r.fromId, toId: r.toId, distance: r.distance };
  let distance = 0;
  for (const mode of ["horse", "foot", "ship"] as const) {
    const minutes = r.travelTime?.[mode];
    if (minutes !== undefined) {
      distance = Math.round((minutes / 60) * LEGACY_SPEED[mode]);
      break;
    }
  }
  return { fromId: r.fromId, toId: r.toId, distance };
}
