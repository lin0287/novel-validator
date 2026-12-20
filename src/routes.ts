import type { LocationId, Route, TravelMode } from "./types.js";

export const TRAVEL_MODES: TravelMode[] = ["foot", "horse", "ship"];

/**
 * How the Routes page shows a route. Routes are stored directed; a two-way row
 * stands for A→B plus B→A with the same travel times.
 */
export interface RouteRow {
  fromId: LocationId;
  toId: LocationId;
  twoWay: boolean;
  travelTime: Route["travelTime"];
}

function sameTimes(a: Route["travelTime"], b: Route["travelTime"]): boolean {
  return TRAVEL_MODES.every((m) => a[m] === b[m]);
}

/** Pair each A→B route with a matching B→A route (same times) into one two-way row. */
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
        sameTimes(o.travelTime, r.travelTime),
    );
    if (back >= 0) used.add(back);
    rows.push({ fromId: r.fromId, toId: r.toId, twoWay: back >= 0, travelTime: { ...r.travelTime } });
  });
  return rows;
}

/** Turn rows back into the directed routes the rules engine reads. */
export function expandRows(rows: RouteRow[]): Route[] {
  return rows.flatMap((row) => {
    const there: Route = { fromId: row.fromId, toId: row.toId, travelTime: { ...row.travelTime } };
    if (!row.twoWay) return [there];
    return [there, { fromId: row.toId, toId: row.fromId, travelTime: { ...row.travelTime } }];
  });
}

/** Drop every route that starts or ends at the given location. */
export function removeRoutesFor(routes: Route[], locationId: LocationId): Route[] {
  return routes.filter((r) => r.fromId !== locationId && r.toId !== locationId);
}
