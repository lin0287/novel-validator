import { useState } from "react";
import type { Project, VerbRequirement } from "@engine/types.js";
import { BUILT_IN_VERB_REQUIREMENTS, resolveVerbTable } from "@engine/rules/verb-requirements.js";
import RequirementInput from "./RequirementInput";

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
}

/**
 * Edits the verb table used by the trait-conflict rule. Built-in verbs can be
 * overridden (and reset); project verbs can be added and removed. Everything is
 * stored in Project.customVerbRequirements, so the built-in table never changes.
 */
export default function VerbTableEditor({ project, onProjectChange }: Props) {
  const [newVerb, setNewVerb] = useState("");
  const custom = project.customVerbRequirements ?? {};
  const table = resolveVerbTable(project);
  const verbs = Object.keys(table).sort();

  const setCustom = (next: Record<string, VerbRequirement>) => {
    const { customVerbRequirements: _old, ...rest } = project;
    onProjectChange(Object.keys(next).length ? { ...rest, customVerbRequirements: next } : rest);
  };

  const setVerb = (verb: string, req: VerbRequirement) => setCustom({ ...custom, [verb]: req });

  const removeCustom = (verb: string) => {
    const next = { ...custom };
    delete next[verb];
    setCustom(next);
  };

  const addVerb = () => {
    const verb = newVerb.trim().toLowerCase().replace(/\s+/g, "-");
    if (!verb || table[verb]) return;
    setVerb(verb, { needsOneOf: [] });
    setNewVerb("");
  };

  return (
    <div className="profile-editor">
      <div className="profile-editor-header">
        <span className="profile-kind-badge">Rules</span>
        <h2 className="profile-name">Verb table</h2>
      </div>

      <div className="meta-section">
        <p className="meta-empty">
          Each verb lists the traits a character needs to perform it. Any one of the listed
          traits is enough. The trait-conflict check uses this table for actions in scenes.
        </p>

        {verbs.map((verb) => {
          const builtIn = verb in BUILT_IN_VERB_REQUIREMENTS;
          const overridden = builtIn && verb in custom;
          return (
            <div key={verb} className="verb-row">
              <span className="verb-name">{verb}</span>
              <span className={`verb-source${overridden ? " overridden" : ""}`}>
                {builtIn ? (overridden ? "edited" : "built-in") : "project"}
              </span>
              <RequirementInput
                className="verb-reqs"
                value={table[verb]}
                onCommit={(req) => setVerb(verb, req)}
              />
              {(overridden || !builtIn) && (
                <button
                  className="btn-remove"
                  title={builtIn ? "Reset to built-in" : "Remove verb"}
                  onClick={() => removeCustom(verb)}
                >
                  {builtIn ? "↺" : "×"}
                </button>
              )}
            </div>
          );
        })}

        <div className="verb-row">
          <input
            type="text"
            className="verb-new"
            value={newVerb}
            placeholder="new verb, e.g. swims"
            onChange={(e) => setNewVerb(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addVerb();
            }}
          />
          <button className="btn-small" onClick={addVerb}>
            + Add verb
          </button>
        </div>
      </div>
    </div>
  );
}
