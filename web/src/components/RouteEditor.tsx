import { useEffect, useRef, useState } from "react";
import type { Project } from "@engine/types.js";
import { expandRows, groupRoutes, type RouteRow } from "@engine/routes.js";
import { formatDuration } from "@engine/world-time.js";
import {
  DEFAULT_TRAVEL_SPEED,
  shortestDistance,
  travelMinutes,
  travelSpeedOf,
} from "@engine/rules/impossible-travel.js";

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
  /** Row picked in the sidebar: highlighted and scrolled into view. */
  focusIndex?: number | undefined;
}

/**
 * Edits the routes between locations. The impossible-travel check finds the
 * shortest path through the routes and divides it by the character's travel speed.
 */
export default function RouteEditor({ project, onProjectChange, focusIndex }: Props) {
  const focusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusIndex]);

  const rows = groupRoutes(project.routes);
  const locations = project.locations;

  const setRows = (next: RouteRow[]) => onProjectChange({ ...project, routes: expandRows(next) });
  const updateRow = (index: number, patch: Partial<RouteRow>) =>
    setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const removeRow = (index: number) => setRows(rows.filter((_, i) => i !== index));

  const addRow = () => {
    const [a, b] = locations;
    if (!a || !b) return;
    setRows([...rows, { fromId: a.id, toId: b.id, twoWay: true, distance: 0 }]);
  };

  const locationOptions = locations.map((l) => (
    <option key={l.id} value={l.id}>{l.name || "Unnamed"}</option>
  ));

  return (
    <div className="profile-editor">
      <div className="profile-editor-header">
        <span className="profile-kind-badge">World</span>
        <h2 className="profile-name">Routes</h2>
      </div>

      <div className="meta-section">
        <p className="meta-empty">
          A route is a path between two locations and how long it is. Travel time is the
          distance divided by the character's travel speed, which you set on each character
          (characters without one walk at {DEFAULT_TRAVEL_SPEED} km/h). The impossible-travel
          check uses the shortest path through all routes.
        </p>

        {locations.length < 2 ? (
          <p className="meta-empty">Add at least two locations to the codex before adding routes.</p>
        ) : (
          <div className="route-list">
            {rows.length > 0 && (
              <div className="route-row route-head">
                <span className="route-ends">From / to</span>
                <span className="route-distance">Distance</span>
                <span className="route-spacer" />
              </div>
            )}

            {rows.map((row, i) => {
              const sameEnds = row.fromId === row.toId;
              return (
                <div
                  key={i}
                  ref={i === focusIndex ? focusRef : undefined}
                  className={`route-block${i === focusIndex ? " focused" : ""}`}
                >
                  <div className="route-row">
                    <span className="route-ends">
                      <select value={row.fromId} onChange={(e) => updateRow(i, { fromId: e.target.value })}>
                        {locationOptions}
                      </select>
                      <button
                        className="route-direction"
                        title={row.twoWay ? "Both directions (click for one way only)" : "One way only (click for both directions)"}
                        onClick={() => updateRow(i, { twoWay: !row.twoWay })}
                      >
                        {row.twoWay ? "⇄" : "→"}
                      </button>
                      <select value={row.toId} onChange={(e) => updateRow(i, { toId: e.target.value })}>
                        {locationOptions}
                      </select>
                    </span>
                    <DistanceInput
                      key={row.distance}
                      value={row.distance}
                      onCommit={(distance) => updateRow(i, { distance })}
                    />
                    <button className="btn-remove" title="Delete route" onClick={() => removeRow(i)}>
                      ×
                    </button>
                  </div>
                  {sameEnds && <div className="route-hint">Pick two different locations.</div>}
                  {!sameEnds && !(row.distance > 0) && (
                    <div className="route-hint">No distance set yet, so the check ignores this route.</div>
                  )}
                </div>
              );
            })}

            <button className="item-event-add" onClick={addRow}>
              + Add route
            </button>

            <TripPlanner project={project} />
          </div>
        )}
      </div>
    </div>
  );
}

function DistanceInput({ value, onCommit }: { value: number; onCommit: (km: number) => void }) {
  const shown = value > 0 ? String(value) : "";
  const [text, setText] = useState(shown);
  const [bad, setBad] = useState(false);

  const commit = () => {
    const trimmed = text.trim();
    const km = trimmed === "" ? 0 : Number(trimmed);
    if (!Number.isFinite(km) || km < 0) {
      setBad(true);
      return;
    }
    setBad(false);
    if (km !== value) onCommit(km);
  };

  return (
    <span className="route-distance">
      <input
        type="text"
        inputMode="decimal"
        className={bad ? "invalid" : undefined}
        aria-label="Distance in km"
        title={bad ? "Enter a number of km" : "Distance in km"}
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
      <span className="route-unit">km</span>
    </span>
  );
}

/** Shows the shortest distance between two locations and how long a character takes. */
function TripPlanner({ project }: { project: Project }) {
  const { locations, characters } = project;
  const [fromId, setFromId] = useState(locations[0]?.id ?? "");
  const [toId, setToId] = useState(locations[1]?.id ?? "");
  const [charId, setCharId] = useState("");
  const distance = shortestDistance(fromId, toId, project.routes);
  const speed = travelSpeedOf(characters.find((c) => c.id === charId));

  const options = locations.map((l) => (
    <option key={l.id} value={l.id}>{l.name || "Unnamed"}</option>
  ));

  return (
    <div className="route-lookup">
      <span className="section-heading">Trip planner</span>
      <div className="route-lookup-row">
        <select value={fromId} onChange={(e) => setFromId(e.target.value)}>{options}</select>
        <span>to</span>
        <select value={toId} onChange={(e) => setToId(e.target.value)}>{options}</select>
        <span>for</span>
        <select value={charId} onChange={(e) => setCharId(e.target.value)}>
          <option value="">anyone walking</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>{c.name || "Unnamed"}</option>
          ))}
        </select>
      </div>
      <div className="route-lookup-result">
        {distance === null
          ? "No route connects these locations."
          : `${Number(distance.toFixed(1))} km, ${formatDuration(travelMinutes(distance, speed), project.calendar)} at ${speed} km/h`}
      </div>
    </div>
  );
}
