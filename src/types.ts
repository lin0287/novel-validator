export type CharacterId = string;
export type LocationId = string;
export type ItemId = string;
export type SceneId = string;
export type MomentId = string;

/** Minutes since the world epoch. */
export type WorldTime = number;

export type TraitCategory = "appearance" | "body" | "ability" | "other";

export interface Trait {
  id: string;
  category: TraitCategory;
  /** Trait identifier, e.g. "hair-colour", "left-arm", "night-vision". */
  key: string;
  /** Trait value, e.g. "black", "missing", "functional". */
  value: string;
  /** World time from which this trait is active (inclusive). Undefined = since the beginning. */
  validFrom?: WorldTime;
  /** World time at which this trait ends (exclusive). Undefined = forever. */
  validUntil?: WorldTime;
}

export interface Character {
  id: CharacterId;
  name: string;
  aliases?: string[];
  description?: string;
  notes?: string;
  traits?: Trait[];
  /** How fast the character travels, in km/h. Falls back to DEFAULT_TRAVEL_SPEED. */
  travelSpeed?: number;
}

export interface Location {
  id: LocationId;
  name: string;
  /** Parent location id for nesting (region > town > room). */
  parentId?: LocationId;
  description?: string;
  notes?: string;
}

export type ItemKind = "item" | "equipment";

export interface Item {
  id: ItemId;
  name: string;
  description?: string;
  kind: ItemKind;
  /** Character who starts with the item before any scene begins. */
  initialOwnerId?: CharacterId;
}

export type ItemEventKind = "acquired" | "used" | "lost" | "destroyed" | "given";

export interface ItemEvent {
  kind: ItemEventKind;
  itemId: ItemId;
  /**
   * Who performs the event: the user, finder, loser or giver. Optional; when set,
   * the item-custody rule checks that this character actually holds the item.
   */
  characterId?: CharacterId;
  /** For 'given': the character receiving the item. */
  targetCharacterId?: CharacterId;
  note?: string;
}

/** A travel link between two locations, directed (add both directions for bidirectional). */
export interface Route {
  fromId: LocationId;
  toId: LocationId;
  /** Distance in km. Routes without a positive distance are ignored by the travel check. */
  distance: number;
}

export type EventType = "DEATH" | "DEPARTED" | "TRANSFER" | "LOST" | "DESTROYED";

export interface Event {
  type: EventType;
  entityId: CharacterId | ItemId;
  worldTime: WorldTime;
  sceneId: SceneId;
  /** For TRANSFER: the new holder's id. */
  toId?: CharacterId;
  note?: string;
}

/** One entity (character or item) present at a specific world time and location. */
export interface Appearance {
  entityId: CharacterId | ItemId;
  locationId: LocationId;
  worldTime: WorldTime;
  sceneId: SceneId;
  momentId: MomentId;
}

/** Records a character gaining or losing a trait at this moment's world time. */
export interface TraitChange {
  /** References Trait.id on the character's traits array. */
  traitId: string;
  characterId: CharacterId;
  kind: "gains" | "loses";
}

/** An action performed by a character at this moment. The rules engine validates it against the character's traits. */
export interface CharacterAction {
  characterId: CharacterId;
  /** A verb from the built-in or project-custom verb table, e.g. "writes", "draws", "runs". */
  verb: string;
  /**
   * Trait requirements for this one action. When set, they replace the verb table's
   * entry for this verb; when absent, the verb table decides.
   */
  requirements?: VerbRequirement;
}

/** One OR-group of traits: the requirement is met when at least one alternative is active. */
export interface VerbRequirement {
  needsOneOf: Array<{ key: string; value: string }>;
}

/** A single point in time within a scene. */
export interface Moment {
  id: MomentId;
  sceneId: SceneId;
  worldTime: WorldTime;
  locationId: LocationId;
  /** Characters present at this moment. */
  characterIds: CharacterId[];
  events?: Event[];
  /** Item state changes that occur at this moment. */
  itemEvents?: ItemEvent[];
  /** Trait changes (gains/loses) that occur at this moment. */
  traitChanges?: TraitChange[];
  /** Actions performed by characters at this moment, validated against their traits. */
  actions?: CharacterAction[];
  /** Prose position (character offset) if anchored to scene text. */
  proseOffset?: number;
}

export interface Scene {
  id: SceneId;
  chapterId: string;
  /** Reading order within the chapter (1-based). */
  order: number;
  title?: string;
  moments: Moment[];
  flashback?: boolean;
  dream?: boolean;
}

export interface Chapter {
  id: string;
  projectId: string;
  /** Reading order (1-based). */
  order: number;
  title?: string;
  scenes: Scene[];
}

export interface CalendarDef {
  /** Names of months in order. */
  monthNames: string[];
  /** Days per month (parallel array to monthNames). */
  daysPerMonth: number[];
  /** Minutes per day. */
  minutesPerDay: number;
}

export interface Project {
  id: string;
  title: string;
  characters: Character[];
  locations: Location[];
  items: Item[];
  routes: Route[];
  chapters: Chapter[];
  calendar: CalendarDef;
  /** Per-project overrides / additions to the built-in verb requirements table. */
  customVerbRequirements?: Record<string, VerbRequirement>;
}
