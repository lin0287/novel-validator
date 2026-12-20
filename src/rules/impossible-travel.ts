import type { Character, LocationId, Project, Route } from "../types.js";
import { buildCharacterAppearances } from "./collect-appearances.js";
import type { Issue } from "./issue.js";
import { formatDuration } from "../world-time.js";

/** Walking pace, used for characters without their own travel speed. */
export const DEFAULT_TRAVEL_SPEED = 5;

/** A character's travel speed in km/h, or the default when not set. */
export function travelSpeedOf(character: Character | undefined): number {
  const speed = character?.travelSpeed;
  return speed !== undefined && speed > 0 ? speed : DEFAULT_TRAVEL_SPEED;
}

/** Minutes needed to cover a distance (km) at a speed (km/h), rounded up. */
export function travelMinutes(distance: number, speed: number): number {
  return Math.ceil((distance / speed) * 60);
}

/**
 * Dijkstra over the route graph. Returns the shortest distance in km between
 * two locations, or null if no path of routes connects them. Routes without a
 * positive distance are ignored.
 */
export function shortestDistance(
  from: LocationId,
  to: LocationId,
  routes: Route[],
): number | null {
  if (from === to) return 0;

  const dist = new Map<LocationId, number>();
  dist.set(from, 0);

  // [distance, nodeId] — sorted ascending each iteration (small graph, fine)
  const queue: [number, LocationId][] = [[0, from]];

  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const entry = queue.shift();
    if (!entry) break;
    const [cost, node] = entry;

    if (node === to) return cost;
    if (cost > (dist.get(node) ?? Infinity)) continue;

    for (const route of routes) {
      if (route.fromId !== node) continue;
      if (!(route.distance > 0)) continue;
      const newCost = cost + route.distance;
      if (newCost < (dist.get(route.toId) ?? Infinity)) {
        dist.set(route.toId, newCost);
        queue.push([newCost, route.toId]);
      }
    }
  }

  return null; // no path
}

function formatKm(km: number): string {
  return `${Number(km.toFixed(1))} km`;
}

/**
 * Flag any character whose consecutive appearances (sorted by world time) are
 * in different locations with a time gap smaller than the shortest route
 * distance divided by the character's travel speed.
 *
 * Pairs at identical world times are skipped — those are caught by the
 * double-presence rule.
 */
export function checkImpossibleTravel(project: Project): Issue[] {
  const byChar = buildCharacterAppearances(project);
  const charById = new Map(project.characters.map((c) => [c.id, c]));
  const issues: Issue[] = [];

  for (const [charId, appearances] of byChar) {
    const character = charById.get(charId);
    const speed = travelSpeedOf(character);

    for (let i = 0; i < appearances.length - 1; i++) {
      const a = appearances[i]!;
      const b = appearances[i + 1]!;

      if (a.locationId === b.locationId) continue;
      const gap = b.worldTime - a.worldTime;
      if (gap <= 0) continue; // same time: double-presence handles this

      const distance = shortestDistance(a.locationId, b.locationId, project.routes);
      if (distance === null) continue;
      const minTravel = travelMinutes(distance, speed);
      if (gap >= minTravel) continue;

      const fromName =
        project.locations.find((l) => l.id === a.locationId)?.name ?? a.locationId;
      const toName =
        project.locations.find((l) => l.id === b.locationId)?.name ?? b.locationId;

      issues.push({
        rule: "impossible-travel",
        severity: "error",
        message: `${character?.name ?? charId} travels ${fromName} → ${toName} in ${formatDuration(gap, project.calendar)}, but the shortest route is ${formatKm(distance)}, which takes ${formatDuration(minTravel, project.calendar)} at ${speed} km/h`,
        characterId: charId,
        sceneIds: [...new Set([a.sceneId, b.sceneId])],
        momentIds: [a.momentId, b.momentId],
      });
    }
  }

  return issues;
}
