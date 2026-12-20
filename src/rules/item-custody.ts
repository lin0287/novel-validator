import type {
  CharacterId,
  ItemEvent,
  ItemEventKind,
  ItemId,
  MomentId,
  Project,
  SceneId,
  WorldTime,
} from "../types.js";
import type { Issue } from "./issue.js";
import { fromWorldTime, formatWorldDate } from "../world-time.js";

/** One item event placed on the world timeline. */
interface TimedItemEvent {
  event: ItemEvent;
  worldTime: WorldTime;
  sceneId: SceneId;
  momentId: MomentId;
  /** Events in flashback scenes change custody but are never flagged. */
  flashback: boolean;
}

/** Where an item's current custody state came from. */
interface StateOrigin {
  worldTime: WorldTime;
  sceneId: SceneId;
  momentId: MomentId;
}

type ItemState =
  | { status: "held"; holder: CharacterId | undefined; since: StateOrigin | undefined }
  | { status: "lost" | "destroyed"; since: StateOrigin };

const VERB: Record<ItemEventKind, string> = {
  acquired: "acquired",
  used: "used",
  lost: "lost",
  destroyed: "destroyed",
  given: "given away",
};

/**
 * Collect every item event, grouped by item and sorted into world-time order.
 * Events at the same world time keep reading order (stable sort), so events
 * inside one moment replay in the order they were recorded.
 * Dream scenes are skipped: nothing that happens in a dream changes custody.
 */
function collectItemEvents(project: Project): Map<ItemId, TimedItemEvent[]> {
  const byItem = new Map<ItemId, TimedItemEvent[]>();

  const chapters = [...project.chapters].sort((a, b) => a.order - b.order);
  for (const chapter of chapters) {
    const scenes = [...chapter.scenes].sort((a, b) => a.order - b.order);
    for (const scene of scenes) {
      if (scene.dream) continue;
      for (const moment of scene.moments) {
        for (const event of moment.itemEvents ?? []) {
          let list = byItem.get(event.itemId);
          if (!list) {
            list = [];
            byItem.set(event.itemId, list);
          }
          list.push({
            event,
            worldTime: moment.worldTime,
            sceneId: scene.id,
            momentId: moment.id,
            flashback: scene.flashback ?? false,
          });
        }
      }
    }
  }

  for (const list of byItem.values()) {
    list.sort((a, b) => a.worldTime - b.worldTime);
  }

  return byItem;
}

/**
 * Replay each item's events in world-time order and flag:
 * - any event after the item was destroyed (error);
 * - any event other than "acquired" after the item was lost (warning; an
 *   "acquired" event records it being found again);
 * - "used" or "given" by a character who doesn't hold the item (warning; only
 *   when the event names who performs it and the holder is known).
 *
 * Two events at the same world time in different moments have no reliable
 * order, so they are never flagged against each other. Events in flashback
 * scenes update custody but are not flagged.
 */
export function checkItemCustody(project: Project): Issue[] {
  const eventsByItem = collectItemEvents(project);
  if (eventsByItem.size === 0) return [];

  const itemById = new Map(project.items.map((it) => [it.id, it]));
  const charName = (id: CharacterId) =>
    project.characters.find((c) => c.id === id)?.name ?? id;
  const date = (wt: WorldTime) =>
    formatWorldDate(fromWorldTime(wt, project.calendar), project.calendar);

  const issues: Issue[] = [];

  for (const [itemId, events] of eventsByItem) {
    const item = itemById.get(itemId);
    const itemName = item?.name ?? itemId;
    let state: ItemState = {
      status: "held",
      holder: item?.initialOwnerId,
      since: undefined,
    };

    for (const e of events) {
      const { event } = e;
      const actor = event.characterId;
      const at: StateOrigin = { worldTime: e.worldTime, sceneId: e.sceneId, momentId: e.momentId };

      const comparable = (origin: StateOrigin | undefined): origin is StateOrigin =>
        origin !== undefined &&
        !e.flashback &&
        (e.worldTime > origin.worldTime || e.momentId === origin.momentId);

      const flag = (
        severity: Issue["severity"],
        message: string,
        origin: StateOrigin | undefined,
      ) => {
        const issue: Issue = {
          rule: "item-custody",
          severity,
          message,
          itemId,
          sceneIds: origin ? [origin.sceneId, e.sceneId] : [e.sceneId],
          momentIds: origin ? [origin.momentId, e.momentId] : [e.momentId],
        };
        if (actor !== undefined) issue.characterId = actor;
        issues.push(issue);
      };

      if (state.status === "destroyed") {
        if (comparable(state.since)) {
          flag(
            "error",
            `${itemName} is ${VERB[event.kind]} at ${date(e.worldTime)} but was destroyed at ${date(state.since.worldTime)}`,
            state.since,
          );
        }
        continue; // A destroyed item stays destroyed.
      }

      if (state.status === "lost") {
        if (event.kind === "acquired") {
          state = { status: "held", holder: actor, since: at };
          continue;
        }
        if (comparable(state.since)) {
          flag(
            "warning",
            `${itemName} is ${VERB[event.kind]} at ${date(e.worldTime)} but was lost at ${date(state.since.worldTime)}, and no "acquired" event records it being found`,
            state.since,
          );
          continue; // Still lost: don't let a flagged event change custody.
        }
        // Same world time in another moment: order unknown, so apply it as written.
      }

      const holder = state.status === "held" ? state.holder : undefined;
      const holderSince = state.status === "held" ? state.since : undefined;

      switch (event.kind) {
        case "used":
        case "given":
          if (
            actor !== undefined &&
            holder !== undefined &&
            actor !== holder &&
            !e.flashback &&
            (holderSince === undefined || comparable(holderSince))
          ) {
            flag(
              "warning",
              `${charName(actor)} ${event.kind === "used" ? "uses" : "gives away"} ${itemName} at ${date(e.worldTime)} but ${charName(holder)} holds it`,
              holderSince,
            );
          }
          if (event.kind === "given") {
            state = { status: "held", holder: event.targetCharacterId, since: at };
          }
          break;
        case "acquired":
          state = { status: "held", holder: actor, since: at };
          break;
        case "lost":
          state = { status: "lost", since: at };
          break;
        case "destroyed":
          state = { status: "destroyed", since: at };
          break;
      }
    }
  }

  return issues;
}
