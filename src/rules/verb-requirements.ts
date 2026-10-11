/** One OR-group of traits that must be satisfied (at least one alternative active). */
export interface VerbRequirement {
  needsOneOf: Array<{ key: string; value: string }>;
}

/**
 * Built-in mapping from action verbs to the physical / ability traits they require.
 * Import and extend this object to register project-specific verbs.
 */
export const BUILT_IN_VERB_REQUIREMENTS: Record<string, VerbRequirement> = {
  writes:       { needsOneOf: [{ key: "right-arm", value: "functional" }, { key: "left-arm", value: "functional" }] },
  draws:        { needsOneOf: [{ key: "right-arm", value: "functional" }, { key: "left-arm", value: "functional" }] },
  paints:       { needsOneOf: [{ key: "right-arm", value: "functional" }, { key: "left-arm", value: "functional" }] },
  sketches:     { needsOneOf: [{ key: "right-arm", value: "functional" }, { key: "left-arm", value: "functional" }] },
  "swings-sword": { needsOneOf: [{ key: "right-arm", value: "functional" }, { key: "left-arm", value: "functional" }] },
  runs:         { needsOneOf: [{ key: "right-leg", value: "functional" }, { key: "left-leg", value: "functional" }] },
  walks:        { needsOneOf: [{ key: "right-leg", value: "functional" }, { key: "left-leg", value: "functional" }] },
  climbs:       { needsOneOf: [{ key: "right-arm", value: "functional" }, { key: "left-arm", value: "functional" }] },
  speaks:       { needsOneOf: [{ key: "voice", value: "functional" }] },
  "reads-map":  { needsOneOf: [{ key: "right-eye", value: "functional" }, { key: "left-eye", value: "functional" }] },
};
