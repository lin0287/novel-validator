import { useEffect, useRef, useState } from "react";
import type { CalendarDef, Project, TravelMode } from "@engine/types.js";
import { expandRows, groupRoutes, TRAVEL_MODES, type RouteRow } from "@engine/routes.js";
import { formatDuration, formatDurationShort, parseDuration } from "@engine/world-time.js";
import { shortestTravelTime } from "@engine/rules/impossible-travel.js";

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
  /** Row picked in the sidebar: highlighted and scrolled into view. */
  focusIndex?: number | undefined;
}

const MODE_LABEL: Record<TravelMode, string> = { foot: "On foot", horse: "Horse", ship: "Ship" };

/**
 * Edits the travel routes between locations. The impossible-travel check uses
 * them: it finds the fastest path through all routes, taking the quickest
 * travel mode set on each route.
 */
export default function RouteEditor({ project, onProjectChange, focusIndex }: Props) {
  const focusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusIndex]);

  const rows = groupRoutes(project.routes);
  const locations = project.locations;
  const nameOf = (id: string) => locations.find((l) => l.id === id)?.name ?? id;

  const setRows = (next: RouteRow[]) => onProjectChange({ ...project, routes: expandRows(next) });
  const updateRow = (index: number, patch: Partial<RouteRow>) =>
    setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const removeRow = (index: number) => setRows(rows.filter((_, i) => i !== index));

  const setTime = (index: number, mode: TravelMode, minutes: number | null) => {
    const row = rows[index];
    if (!row) return;
    const { [mode]: _old, ...rest } = row.travelTime;
    updateRow(index, { travelTime: minutes === null ? rest : { ...rest, [mode]: minutes } });
  };

  const addRow = () => {
    const [a, b] = locations;
    if (!a || !b) return;
    setRows([...rows, { fromId: a.id, toId: b.id, twoWay: true, travelTime: {} }]);
  };

  return (
    <div className="profile-editor">
      <div className="profile-editor-header">
        <span className="profile-kind-badge">World</span>
        <h2 className="profile-name">Routes</h2>
      </div>

      <div className="meta-section">
        <p className="meta-empty">
          A route says how long it takes to travel between two locations by each means of
          travel. Type times like <code>6h</code>, <code>2d 4h</code> or <code>90m</code> (a
          plain number means hours). Leave a box empty if that way of travelling is not possible.
          The impossible-travel check uses the fastest path through all routes.
        </p>

        {locations.length < 2 ? (
          <p className="meta-empty">Add at least two locations to the codex before adding routes.</p>
        ) : (
          <div className="route-list">
            {rows.length > 0 && (
              <div className="route-row route-head">
                <span className="route-ends">From / to</span>
                {TRAVEL_MODES.map((m) => (
                  <span key={m} className="route-time">{MODE_LABEL[m]}</span>
                ))}
                <span className="route-spacer" />
              </div>
            )}

            {rows.map((row, i) => {
              const sameEnds = row.fromId === row.toId;
              const noTimes = TRAVEL_MODES.every((m) => row.travelTime[m] === undefined);
              return (
                <div
                  key={i}
                  ref={i === focusIndex ? focusRef : undefined}
                  className={`route-block${i === focusIndex ? " focused" : ""}`}
                >
                  <div className="route-row">
                    <span className="route-ends">
                      <select
                        value={row.fromId}
                        onChange={(e) => updateRow(i, { fromId: e.target.value })}
                      >
                        {locations.map((l) => (
                          <option key={l.id} value={l.id}>{l.name || "Unnamed"}</option>
                        ))}
                      </select>
                      <button
                        className="route-direction"
                        title={row.twoWay ? "Both directions (click for one way only)" : "One way only (click for both directions)"}
                        onClick={() => updateRow(i, { twoWay: !row.twoWay })}
                      >
                        {row.twoWay ? "⇄" : "→"}
                      </button>
                      <select
                        value={row.toId}
                        onChange={(e) => updateRow(i, { toId: e.target.value })}
                      >
                        {locations.map((l) => (
                          <option key={l.id} value={l.id}>{l.name || "Unnamed"}</option>
                        ))}
                      </select>
                    </span>
                    {TRAVEL_MODES.map((m) => (
                      <DurationInput
                        key={`${m}-${row.travelTime[m] ?? ""}`}
                        value={row.travelTime[m]}
                        calendar={project.calendar}
                        label={`${MODE_LABEL[m]}, ${nameOf(row.fromId)} to ${nameOf(row.toId)}`}
                        onCommit={(minutes) => setTime(i, m, minutes)}
                      />
                    ))}
                    <button className="btn-remove" title="Delete route" onClick={() => removeRow(i)}>
                      ×
                    </button>
                  </div>
                  {sameEnds && <div className="route-hint">Pick two different locations.</div>}
                  {!sameEnds && noTimes && (
                    <div className="route-hint">No times set yet, so the check ignores this route.</div>
                  )}
                </div>
              );
            })}

            <button className="item-event-add" onClick={addRow}>
              + Add route
            </button>

            <FastestLookup project={project} />
          </div>
        )}
      </div>
    </div>
  );
}

function DurationInput({
  value,
  calendar,
  label,
  onCommit,
}: {
  value: number | undefined;
  calendar: CalendarDef;
  label: string;
  onCommit: (minutes: number | null) => void;
}) {
  const shown = value === undefined ? "" : formatDurationShort(value, calendar);
  const [text, setText] = useState(shown);
  const [bad, setBad] = useState(false);

  const commit = () => {
    if (text.trim() === "") {
      setBad(false);
      if (value !== undefined) onCommit(null);
      return;
    }
    const minutes = parseDuration(text, calendar);
    if (minutes === null || minutes <= 0) {
      setBad(true);
      return;
    }
    setBad(false);
    if (minutes !== value) onCommit(minutes);
    else setText(shown);
  };

  return (
    <input
      type="text"
      className={`route-time${bad ? " invalid" : ""}`}
      aria-label={label}
      title={bad ? "Use something like 6h, 2d 4h or 90m" : label}
      value={text}
      placeholder="—"
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(shown);
          setBad(false);
        }
      }}
    />
  );
}

/** Shows the fastest trip between any two locations, so the writer can check the result. */
function FastestLookup({ project }: { project: Project }) {
  const locations = project.locations;
  const [fromId, setFromId] = useState(locations[0]?.id ?? "");
  const [toId, setToId] = useState(locations[1]?.id ?? "");
  const minutes = shortestTravelTime(fromId, toId, project.routes);

  return (
    <div className="route-lookup">
      <span className="section-heading">Fastest trip</span>
      <div className="route-lookup-row">
        <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name || "Unnamed"}</option>
          ))}
        </select>
        <span>to</span>
        <select value={toId} onChange={(e) => setToId(e.target.value)}>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name || "Unnamed"}</option>
          ))}
        </select>
        <span className="route-lookup-result">
          {minutes === null ? "no route" : formatDuration(minutes, project.calendar)}
        </span>
      </div>
    </div>
  );
}
