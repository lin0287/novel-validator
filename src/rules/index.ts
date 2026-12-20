export type { Issue, RuleName, Severity } from "./issue.js";
export { checkDoublePresence } from "./double-presence.js";
export {
  checkImpossibleTravel,
  DEFAULT_TRAVEL_SPEED,
  shortestDistance,
  travelMinutes,
  travelSpeedOf,
} from "./impossible-travel.js";
export { checkDeadOrGone } from "./dead-or-gone.js";
export { checkTraitConflict } from "./trait-conflict.js";
export { checkItemCustody } from "./item-custody.js";
export { BUILT_IN_VERB_REQUIREMENTS, resolveVerbTable } from "./verb-requirements.js";
export type { VerbRequirement } from "./verb-requirements.js";
