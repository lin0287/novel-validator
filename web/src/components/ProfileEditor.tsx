import { useCallback } from "react";
import { DEFAULT_TRAVEL_SPEED } from "@engine/rules/impossible-travel.js";
import type { Project, Character, Location, Item, ItemKind, Trait, TraitCategory } from "@engine/types.js";

const TRAIT_CATEGORIES: TraitCategory[] = ["appearance", "body", "ability", "other"];

const TRAIT_PRESETS: Array<{ category: TraitCategory; key: string; placeholder: string }> = [
  { category: "appearance", key: "hair-colour",  placeholder: "e.g. black, auburn, grey" },
  { category: "appearance", key: "eye-colour",   placeholder: "e.g. blue, brown, amber" },
  { category: "appearance", key: "height",        placeholder: "e.g. tall, short, average" },
  { category: "appearance", key: "build",         placeholder: "e.g. lean, stocky, wiry" },
  { category: "body",       key: "right-arm",     placeholder: "e.g. functional, missing" },
  { category: "body",       key: "left-arm",      placeholder: "e.g. functional, missing" },
  { category: "body",       key: "right-leg",     placeholder: "e.g. functional, missing" },
  { category: "body",       key: "left-leg",      placeholder: "e.g. functional, missing" },
  { category: "body",       key: "voice",         placeholder: "e.g. functional, mute" },
  { category: "ability",    key: "night-vision",  placeholder: "e.g. active, inactive" },
  { category: "ability",    key: "magic",         placeholder: "e.g. bound, unbound" },
];

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export type ProfileKind = "character" | "item" | "location";

interface Props {
  profileKind: ProfileKind;
  entityId: string;
  project: Project;
  onProjectChange: (p: Project) => void;
}

const KIND_LABELS: Record<ProfileKind, string> = {
  character: "Character",
  item: "Item",
  location: "Location",
};

export default function ProfileEditor({ profileKind, entityId, project, onProjectChange }: Props) {
  const updateCharacter = useCallback(
    (updates: Partial<Character>) => {
      onProjectChange({
        ...project,
        characters: project.characters.map((c) =>
          c.id === entityId ? { ...c, ...updates } : c,
        ),
      });
    },
    [project, entityId, onProjectChange],
  );

  const updateLocation = useCallback(
    (updates: Partial<Location>) => {
      onProjectChange({
        ...project,
        locations: project.locations.map((l) =>
          l.id === entityId ? { ...l, ...updates } : l,
        ),
      });
    },
    [project, entityId, onProjectChange],
  );

  const updateItem = useCallback(
    (updates: Partial<Item>) => {
      onProjectChange({
        ...project,
        items: project.items.map((i) => (i.id === entityId ? { ...i, ...updates } : i)),
      });
    },
    [project, entityId, onProjectChange],
  );

  const addTrait = useCallback(() => {
    const char = project.characters.find((c) => c.id === entityId);
    if (!char) return;
    const newTrait: Trait = { id: `trait-${uid()}`, category: "appearance", key: "", value: "" };
    updateCharacter({ traits: [...(char.traits ?? []), newTrait] });
  }, [project, entityId, updateCharacter]);

  const updateTrait = useCallback(
    (traitId: string, updates: Partial<Trait>) => {
      const char = project.characters.find((c) => c.id === entityId);
      if (!char) return;
      updateCharacter({
        traits: (char.traits ?? []).map((t) => (t.id === traitId ? { ...t, ...updates } : t)),
      });
    },
    [project, entityId, updateCharacter],
  );

  const removeTrait = useCallback(
    (traitId: string) => {
      const char = project.characters.find((c) => c.id === entityId);
      if (!char) return;
      updateCharacter({ traits: (char.traits ?? []).filter((t) => t.id !== traitId) });
    },
    [project, entityId, updateCharacter],
  );

  if (profileKind === "character") {
    const char = project.characters.find((c) => c.id === entityId);
    if (!char) return <div className="no-scene"><p>Character not found.</p></div>;

    const traits = char.traits ?? [];

    return (
      <div className="profile-editor">
        <div className="profile-editor-header">
          <span className="profile-kind-badge">Character</span>
          <h2 className="profile-name">{char.name || "Unnamed"}</h2>
        </div>

        <div className="meta-section">
          <div className="meta-row">
            <label>Name</label>
            <input
              type="text"
              value={char.name}
              placeholder="Character name"
              onChange={(e) => updateCharacter({ name: e.target.value })}
            />
          </div>

          <div className="meta-row">
            <label>Travel speed</label>
            <div className="speed-field">
              <input
                type="number"
                min={0}
                step="any"
                value={char.travelSpeed ?? ""}
                placeholder={String(DEFAULT_TRAVEL_SPEED)}
                onChange={(e) => {
                  const speed = e.target.valueAsNumber;
                  const { travelSpeed: _old, ...rest } = char;
                  onProjectChange({
                    ...project,
                    characters: project.characters.map((c) =>
                      c.id === entityId ? (speed > 0 ? { ...rest, travelSpeed: speed } : rest) : c,
                    ),
                  });
                }}
              />
              <span className="speed-unit">km/h</span>
              <span className="speed-hint">
                {char.travelSpeed === undefined
                  ? `Not set: uses walking pace (${DEFAULT_TRAVEL_SPEED} km/h)`
                  : "Used to work out how long their journeys take"}
              </span>
            </div>
          </div>

          <div className="meta-row">
            <label>Aliases</label>
            <input
              type="text"
              value={(char.aliases ?? []).join(", ")}
              placeholder="Comma-separated aliases"
              onChange={(e) =>
                updateCharacter({
                  aliases: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>

          <div className="meta-row meta-row-tall">
            <label>Description</label>
            <textarea
              value={char.description ?? ""}
              placeholder="A brief description of this character"
              rows={3}
              onChange={(e) => updateCharacter({ description: e.target.value })}
            />
          </div>

          <div className="meta-row meta-row-tall">
            <label>Notes</label>
            <textarea
              value={char.notes ?? ""}
              placeholder="Private notes — story secrets, arc reminders, continuity flags"
              rows={4}
              onChange={(e) => updateCharacter({ notes: e.target.value })}
            />
          </div>
        </div>

        {/* ── Traits ─────────────────────────────────────────────────── */}
        <div className="meta-section">
          <div className="section-heading-row">
            <h3 className="section-heading">Traits</h3>
            <button className="btn-small" onClick={addTrait}>+ Add trait</button>
          </div>

          {traits.length === 0 && (
            <p className="meta-empty">No traits recorded. Add physical traits the rules engine can check.</p>
          )}

          {traits.map((trait) => {
            const preset = TRAIT_PRESETS.find((p) => p.key === trait.key);
            return (
              <div key={trait.id} className="trait-row">
                <div className="trait-row-fields">
                  <select
                    className="trait-category"
                    value={trait.category}
                    onChange={(e) => updateTrait(trait.id, { category: e.target.value as TraitCategory })}
                  >
                    {TRAIT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>

                  <div className="trait-key-wrap">
                    <input
                      list={`preset-keys-${trait.id}`}
                      className="trait-key"
                      value={trait.key}
                      placeholder="key, e.g. left-arm"
                      onChange={(e) => {
                        const match = TRAIT_PRESETS.find((p) => p.key === e.target.value);
                        updateTrait(trait.id, {
                          key: e.target.value,
                          ...(match ? { category: match.category } : {}),
                        });
                      }}
                    />
                    <datalist id={`preset-keys-${trait.id}`}>
                      {TRAIT_PRESETS.map((p) => (
                        <option key={p.key} value={p.key} />
                      ))}
                    </datalist>
                  </div>

                  <input
                    className="trait-value"
                    value={trait.value}
                    placeholder={preset?.placeholder ?? "value, e.g. missing"}
                    onChange={(e) => updateTrait(trait.id, { value: e.target.value })}
                  />

                  <input
                    className="trait-time"
                    type="number"
                    value={trait.validFrom ?? ""}
                    placeholder="from (world time)"
                    onChange={(e) => {
                      const char2 = project.characters.find((c) => c.id === entityId);
                      if (!char2) return;
                      const updated = (char2.traits ?? []).map((t) => {
                        if (t.id !== trait.id) return t;
                        const next = { ...t };
                        if (e.target.value === "") delete next.validFrom;
                        else next.validFrom = Number(e.target.value);
                        return next;
                      });
                      updateCharacter({ traits: updated });
                    }}
                  />

                  <input
                    className="trait-time"
                    type="number"
                    value={trait.validUntil ?? ""}
                    placeholder="until (world time)"
                    onChange={(e) => {
                      const char2 = project.characters.find((c) => c.id === entityId);
                      if (!char2) return;
                      const updated = (char2.traits ?? []).map((t) => {
                        if (t.id !== trait.id) return t;
                        const next = { ...t };
                        if (e.target.value === "") delete next.validUntil;
                        else next.validUntil = Number(e.target.value);
                        return next;
                      });
                      updateCharacter({ traits: updated });
                    }}
                  />
                </div>

                <button
                  className="btn-remove"
                  title="Remove trait"
                  onClick={() => removeTrait(trait.id)}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (profileKind === "location") {
    const loc = project.locations.find((l) => l.id === entityId);
    if (!loc) return <div className="no-scene"><p>Location not found.</p></div>;

    const parentOptions = project.locations.filter((l) => l.id !== entityId);

    return (
      <div className="profile-editor">
        <div className="profile-editor-header">
          <span className="profile-kind-badge">Location</span>
          <h2 className="profile-name">{loc.name || "Unnamed"}</h2>
        </div>

        <div className="meta-section">
          <div className="meta-row">
            <label>Name</label>
            <input
              type="text"
              value={loc.name}
              placeholder="Location name"
              onChange={(e) => updateLocation({ name: e.target.value })}
            />
          </div>

          <div className="meta-row">
            <label>Parent</label>
            <select
              value={loc.parentId ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                const next = { ...loc };
                if (val) next.parentId = val;
                else delete next.parentId;
                onProjectChange({
                  ...project,
                  locations: project.locations.map((l) => (l.id === entityId ? next : l)),
                });
              }}
            >
              <option value="">— none —</option>
              {parentOptions.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="meta-row meta-row-tall">
            <label>Description</label>
            <textarea
              value={loc.description ?? ""}
              placeholder="A brief description of this location"
              rows={3}
              onChange={(e) => updateLocation({ description: e.target.value })}
            />
          </div>

          <div className="meta-row meta-row-tall">
            <label>Notes</label>
            <textarea
              value={loc.notes ?? ""}
              placeholder="Private notes — geography details, lore, continuity flags"
              rows={4}
              onChange={(e) => updateLocation({ notes: e.target.value })}
            />
          </div>
        </div>
      </div>
    );
  }

  // item
  const item = project.items.find((i) => i.id === entityId);
  if (!item) return <div className="no-scene"><p>Item not found.</p></div>;

  return (
    <div className="profile-editor">
      <div className="profile-editor-header">
        <span className="profile-kind-badge">{item.kind === "equipment" ? "Equipment" : "Item"}</span>
        <h2 className="profile-name">{item.name || "Unnamed"}</h2>
      </div>

      <div className="meta-section">
        <div className="meta-row">
          <label>Name</label>
          <input
            type="text"
            value={item.name}
            placeholder="Item name"
            onChange={(e) => updateItem({ name: e.target.value })}
          />
        </div>

        <div className="meta-row">
          <label>Kind</label>
          <select
            value={item.kind}
            onChange={(e) => updateItem({ kind: e.target.value as ItemKind })}
          >
            <option value="item">Item</option>
            <option value="equipment">Equipment</option>
          </select>
        </div>

        <div className="meta-row">
          <label>Initial owner</label>
          <select
            value={item.initialOwnerId ?? ""}
            onChange={(e) => {
              const val = e.target.value;
              const next = { ...item };
              if (val) next.initialOwnerId = val;
              else delete next.initialOwnerId;
              onProjectChange({
                ...project,
                items: project.items.map((i) => (i.id === entityId ? next : i)),
              });
            }}
          >
            <option value="">— none —</option>
            {project.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="meta-row meta-row-tall">
          <label>Description</label>
          <textarea
            value={item.description ?? ""}
            placeholder="A brief description of this item"
            rows={3}
            onChange={(e) => updateItem({ description: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}

export { KIND_LABELS };
