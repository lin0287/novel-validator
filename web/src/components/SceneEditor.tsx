import { useCallback, useEffect, useMemo, useRef } from "react";
import { useEditor, EditorContent, ReactRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Mention from "@tiptap/extension-mention";
import tippy, { type Instance } from "tippy.js";
import type {
  Project,
  Scene,
  Moment,
  ItemEvent,
  ItemEventKind,
  TraitChange,
  CharacterAction,
} from "@engine/types.js";
import { resolveVerbTable } from "@engine/rules/verb-requirements.js";
import { fromWorldTime, toWorldTime, formatWorldDate } from "@engine/world-time.js";
import MentionList, { type MentionItem, type MentionListRef } from "./MentionList";
import CharacterPicker from "./CharacterPicker";
import RequirementInput from "./RequirementInput";

const ITEM_EVENT_LABELS: Record<ItemEventKind, string> = {
  acquired: "Acquired",
  used: "Used",
  lost: "Lost",
  destroyed: "Destroyed",
  given: "Given to",
};

interface Props {
  scene: Scene;
  project: Project;
  sceneText: string;
  onSceneChange: (scene: Scene) => void;
  onTextChange: (html: string) => void;
}

type WorldDateField = "year" | "month" | "day" | "hour" | "minute";

function makeDefaultMoment(sceneId: string, project: Project): Moment {
  return {
    id: `mom-${sceneId}-default`,
    sceneId,
    worldTime: 0,
    locationId: project.locations[0]?.id ?? "",
    characterIds: [],
  };
}

export default function SceneEditor({ scene, project, sceneText, onSceneChange, onTextChange }: Props) {
  const projectRef = useRef(project);
  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  const primaryMoment: Moment = scene.moments[0] ?? makeDefaultMoment(scene.id, project);

  const worldDate = fromWorldTime(primaryMoment.worldTime, project.calendar);

  const updateScene = useCallback(
    (updates: Partial<Scene>) => {
      onSceneChange({ ...scene, ...updates } as Scene);
    },
    [scene, onSceneChange],
  );

  const updatePrimaryMoment = useCallback(
    (updates: Partial<Moment>) => {
      const updated: Moment = { ...primaryMoment, ...updates } as Moment;
      const rest = scene.moments.slice(1);
      onSceneChange({ ...scene, moments: [updated, ...rest] });
    },
    [scene, primaryMoment, onSceneChange],
  );

  const handleWorldDateChange = useCallback(
    (field: WorldDateField, raw: string) => {
      const value = parseInt(raw, 10);
      if (isNaN(value)) return;
      const newDate = { ...worldDate, [field]: value };
      updatePrimaryMoment({ worldTime: toWorldTime(newDate, project.calendar) });
    },
    [worldDate, project.calendar, updatePrimaryMoment],
  );

  const mentionExtension = useMemo(() => {
    return Mention.configure({
      HTMLAttributes: { class: "mention" },
      suggestion: {
        items({ query }: { query: string }): MentionItem[] {
          const chars = projectRef.current.characters.map((c) => ({
            id: c.id,
            label: c.name,
            type: "char" as const,
          }));
          const locs = projectRef.current.locations.map((l) => ({
            id: l.id,
            label: l.name,
            type: "loc" as const,
          }));
          return [...chars, ...locs]
            .filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
            .slice(0, 8);
        },

        render() {
          let component: ReactRenderer<MentionListRef>;
          let popup: Instance[];

          return {
            onStart(props) {
              component = new ReactRenderer(MentionList, {
                props,
                editor: props.editor,
              });
              if (!props.clientRect) return;
              popup = tippy("body", {
                getReferenceClientRect: props.clientRect as () => DOMRect,
                appendTo: () => document.body,
                content: component.element,
                showOnCreate: true,
                interactive: true,
                trigger: "manual",
                placement: "bottom-start",
              }) as unknown as Instance[];
            },

            onUpdate(props) {
              component?.updateProps(props);
              if (props.clientRect) {
                popup?.[0]?.setProps({
                  getReferenceClientRect: props.clientRect as () => DOMRect,
                });
              }
            },

            onKeyDown(props) {
              if (props.event.key === "Escape") {
                popup?.[0]?.hide();
                return true;
              }
              return (component?.ref as MentionListRef | null)?.onKeyDown(props) ?? false;
            },

            onExit() {
              popup?.[0]?.destroy();
              component?.destroy();
            },
          };
        },
      },
    });
  }, []);

  const editor = useEditor({
    extensions: [StarterKit, mentionExtension],
    content: sceneText,
    onUpdate({ editor: ed }) {
      onTextChange(ed.getHTML());
    },
  });

  const maxDay = project.calendar.daysPerMonth[worldDate.month - 1] ?? 30;
  const verbTable = resolveVerbTable(project);

  return (
    <div className="scene-editor">
      <div className="meta-section">
        {/* Title */}
        <div className="meta-row">
          <label>Title</label>
          <input
            type="text"
            value={scene.title ?? ""}
            placeholder="Untitled scene"
            onChange={(e) => updateScene({ title: e.target.value })}
          />
        </div>

        {/* Location */}
        <div className="meta-row">
          <label>Location</label>
          <select
            value={primaryMoment.locationId}
            onChange={(e) => updatePrimaryMoment({ locationId: e.target.value })}
          >
            {project.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        {/* Characters */}
        <div className="meta-row">
          <label>Characters</label>
          <CharacterPicker
            characters={project.characters}
            selectedIds={primaryMoment.characterIds}
            onChange={(ids) => updatePrimaryMoment({ characterIds: ids })}
          />
        </div>

        {/* World time */}
        <div className="meta-row">
          <label>World time</label>
          <div className="time-inputs">
            <span className="time-field">
              <span>Year</span>
              <input
                type="number"
                value={worldDate.year}
                min={0}
                onChange={(e) => handleWorldDateChange("year", e.target.value)}
              />
            </span>
            <span className="time-field">
              <span>Month</span>
              <select
                value={worldDate.month}
                onChange={(e) => handleWorldDateChange("month", e.target.value)}
              >
                {project.calendar.monthNames.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </span>
            <span className="time-field">
              <span>Day</span>
              <input
                type="number"
                value={worldDate.day}
                min={1}
                max={maxDay}
                onChange={(e) => handleWorldDateChange("day", e.target.value)}
              />
            </span>
            <span className="time-field">
              <span>Hour</span>
              <input
                type="number"
                value={worldDate.hour}
                min={0}
                max={23}
                onChange={(e) => handleWorldDateChange("hour", e.target.value)}
              />
            </span>
            <span className="time-field">
              <span>Min</span>
              <input
                type="number"
                value={worldDate.minute}
                min={0}
                max={59}
                onChange={(e) => handleWorldDateChange("minute", e.target.value)}
              />
            </span>
          </div>
          <span className="time-formatted">
            {formatWorldDate(worldDate, project.calendar)}
          </span>
        </div>

        {/* Flags */}
        <div className="meta-row meta-flags">
          <label>Flags</label>
          <div className="flags">
            <label className="flag-check">
              <input
                type="checkbox"
                checked={scene.flashback ?? false}
                onChange={(e) => updateScene({ flashback: e.target.checked })}
              />
              Flashback
            </label>
            <label className="flag-check">
              <input
                type="checkbox"
                checked={scene.dream ?? false}
                onChange={(e) => updateScene({ dream: e.target.checked })}
              />
              Dream
            </label>
          </div>
        </div>

        {/* Item events */}
        {project.items.length > 0 && (
          <div className="meta-row meta-row-tall">
            <label>Item events</label>
            <div className="item-events">
              {(primaryMoment.itemEvents ?? []).map((ev, idx) => (
                <div key={idx} className="item-event-row">
                  <select
                    value={ev.kind}
                    onChange={(e) => {
                      const updated = (primaryMoment.itemEvents ?? []).map((x, i) =>
                        i === idx ? { ...x, kind: e.target.value as ItemEventKind } : x,
                      );
                      updatePrimaryMoment({ itemEvents: updated });
                    }}
                  >
                    {(Object.keys(ITEM_EVENT_LABELS) as ItemEventKind[]).map((k) => (
                      <option key={k} value={k}>{ITEM_EVENT_LABELS[k]}</option>
                    ))}
                  </select>
                  <select
                    value={ev.itemId}
                    onChange={(e) => {
                      const updated = (primaryMoment.itemEvents ?? []).map((x, i) =>
                        i === idx ? { ...x, itemId: e.target.value } : x,
                      );
                      updatePrimaryMoment({ itemEvents: updated });
                    }}
                  >
                    {project.items.map((it) => (
                      <option key={it.id} value={it.id}>{it.name}</option>
                    ))}
                  </select>
                  <select
                    value={ev.characterId ?? ""}
                    title="Who performs this event"
                    onChange={(e) => {
                      const val = e.target.value;
                      const updated = (primaryMoment.itemEvents ?? []).map((x, i) => {
                        if (i !== idx) return x;
                        const next = { ...x };
                        if (val) next.characterId = val;
                        else delete next.characterId;
                        return next;
                      });
                      updatePrimaryMoment({ itemEvents: updated });
                    }}
                  >
                    <option value="">— by —</option>
                    {project.characters.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  {ev.kind === "given" && (
                    <select
                      value={ev.targetCharacterId ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const updated = (primaryMoment.itemEvents ?? []).map((x, i) => {
                          if (i !== idx) return x;
                          const next = { ...x };
                          if (val) next.targetCharacterId = val;
                          else delete next.targetCharacterId;
                          return next;
                        });
                        updatePrimaryMoment({ itemEvents: updated });
                      }}
                    >
                      <option value="">— recipient —</option>
                      {project.characters.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                  <button
                    className="item-event-remove"
                    onClick={() => {
                      const updated = (primaryMoment.itemEvents ?? []).filter((_, i) => i !== idx);
                      updatePrimaryMoment({ itemEvents: updated });
                    }}
                    title="Remove event"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                className="item-event-add"
                onClick={() => {
                  const newEv: ItemEvent = {
                    kind: "used",
                    itemId: project.items[0]?.id ?? "",
                  };
                  updatePrimaryMoment({
                    itemEvents: [...(primaryMoment.itemEvents ?? []), newEv],
                  });
                }}
              >
                + Add item event
              </button>
            </div>
          </div>
        )}

        {/* Trait changes */}
        {project.characters.some((c) => (c.traits ?? []).length > 0) && (
          <div className="meta-row meta-row-tall">
            <label>Trait changes</label>
            <div className="item-events">
              {(primaryMoment.traitChanges ?? []).map((tc, idx) => {
                const char = project.characters.find((c) => c.id === tc.characterId);
                const update = (patch: Partial<TraitChange>) => {
                  const updated = (primaryMoment.traitChanges ?? []).map((x, i) =>
                    i === idx ? { ...x, ...patch } : x,
                  );
                  updatePrimaryMoment({ traitChanges: updated });
                };
                return (
                  <div key={idx} className="item-event-row">
                    <select
                      value={tc.characterId}
                      onChange={(e) => {
                        const next = project.characters.find((c) => c.id === e.target.value);
                        update({ characterId: e.target.value, traitId: next?.traits?.[0]?.id ?? "" });
                      }}
                    >
                      {project.characters
                        .filter((c) => (c.traits ?? []).length > 0)
                        .map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                    <select
                      value={tc.kind}
                      onChange={(e) => update({ kind: e.target.value as TraitChange["kind"] })}
                    >
                      <option value="gains">gains</option>
                      <option value="loses">loses</option>
                    </select>
                    <select value={tc.traitId} onChange={(e) => update({ traitId: e.target.value })}>
                      {(char?.traits ?? []).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.key || "(no key)"}: {t.value || "(no value)"}
                        </option>
                      ))}
                    </select>
                    <button
                      className="item-event-remove"
                      onClick={() => {
                        const updated = (primaryMoment.traitChanges ?? []).filter((_, i) => i !== idx);
                        updatePrimaryMoment({ traitChanges: updated });
                      }}
                      title="Remove trait change"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              <button
                className="item-event-add"
                onClick={() => {
                  const char = project.characters.find((c) => (c.traits ?? []).length > 0);
                  if (!char) return;
                  const newTc: TraitChange = {
                    characterId: char.id,
                    traitId: char.traits?.[0]?.id ?? "",
                    kind: "gains",
                  };
                  updatePrimaryMoment({
                    traitChanges: [...(primaryMoment.traitChanges ?? []), newTc],
                  });
                }}
              >
                + Add trait change
              </button>
            </div>
          </div>
        )}

        {/* Actions */}
        {project.characters.length > 0 && (
          <div className="meta-row meta-row-tall">
            <label>Actions</label>
            <div className="item-events">
              <datalist id={`verbs-${scene.id}`}>
                {Object.keys(verbTable).sort().map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
              {(primaryMoment.actions ?? []).map((act, idx) => {
                const update = (next: CharacterAction) => {
                  const updated = (primaryMoment.actions ?? []).map((x, i) => (i === idx ? next : x));
                  updatePrimaryMoment({ actions: updated });
                };
                return (
                  <div key={idx} className="item-event-row">
                    <select
                      value={act.characterId}
                      onChange={(e) => update({ ...act, characterId: e.target.value })}
                    >
                      {project.characters.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="action-verb"
                      list={`verbs-${scene.id}`}
                      value={act.verb}
                      placeholder="verb, e.g. writes"
                      onChange={(e) => update({ ...act, verb: e.target.value })}
                    />
                    <RequirementInput
                      className="action-reqs"
                      value={act.requirements}
                      placeholder={
                        verbTable[act.verb]
                          ? `table: ${verbTable[act.verb]!.needsOneOf.map((r) => `${r.key}:${r.value}`).join(", ")}`
                          : "needs key:value, … (optional)"
                      }
                      onCommit={(req) => {
                        const next = { ...act };
                        if (req.needsOneOf.length > 0) next.requirements = req;
                        else delete next.requirements;
                        update(next);
                      }}
                    />
                    <button
                      className="item-event-remove"
                      onClick={() => {
                        const updated = (primaryMoment.actions ?? []).filter((_, i) => i !== idx);
                        updatePrimaryMoment({ actions: updated });
                      }}
                      title="Remove action"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              <button
                className="item-event-add"
                onClick={() => {
                  const newAct: CharacterAction = {
                    characterId: primaryMoment.characterIds[0] ?? project.characters[0]!.id,
                    verb: "",
                  };
                  updatePrimaryMoment({ actions: [...(primaryMoment.actions ?? []), newAct] });
                }}
              >
                + Add action
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Prose */}
      <div className="prose-section">
        <div className="prose-label">
          Prose{" "}
          <span className="hint">type @ to mention characters and locations</span>
        </div>
        <EditorContent editor={editor} className="tiptap-editor" />
      </div>
    </div>
  );
}
