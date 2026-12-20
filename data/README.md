# Sample story data

`sample-story.json` is a hand-written test fixture for the continuity engine.
It uses a four-month calendar (Frost / Thaw / Bloom / Harvest, 30 days each, standard 24 h days).
All world times are minutes since the world epoch (Year 0, 1 Frost, 00:00).

## Characters

| ID | Name | Travel speed |
|----|------|--------------|
| `char-lyra` | Lyra Ashfen | 5 km/h |
| `char-daron` | Daron Velt | 10 km/h |
| `char-cress` | Cress of Omel | 5 km/h |

Characters without a `travelSpeed` walk at the default 5 km/h.

## Locations and routes

Each route has a distance in km. Travel time = shortest distance ÷ the character's travel speed.

```
Ashvale ──30 km── Ridgepath Pass ──30 km── Ironport
   │                                          │
 240 km                                     120 km
   │                                          │
   └─────────────────── Omel ─────────────────┘
```

| Leg | Distance |
|-----|----------|
| Ashvale ↔ Ridgepath Pass | 30 km |
| Ridgepath Pass ↔ Ironport | 30 km |
| Ashvale ↔ Omel | 240 km |
| Ironport ↔ Omel | 120 km |

Ironport → Ashvale shortest path (via Ridgepath) = 30 + 30 = **60 km**: 6 hours for Daron at 10 km/h.

## Scenes overview

| Scene | World time (key moments) | Characters | Notes |
|-------|--------------------------|------------|-------|
| sc-01 The market at dawn | Y3 M1 D1 08:00–10:00 (518880–519000) | Lyra, Daron | Normal |
| sc-02 Cress arrives by ship | Y3 M1 D1 12:00–14:00 (519120–519240) | Lyra, Cress | Normal |
| sc-03 Daron departs for Ridgepath | Y3 M1 D1 16:00–18:00 (519360–519480) | Daron | Daron departs; DEPARTED event |
| sc-04 Ambush at Ridgepath | Y3 M1 D2 02:00–04:00 (519960–520080) | Daron, Cress | Cress killed; DEATH event |
| sc-05 Daron reaches Ironport | Y3 M1 D2 10:00 (520440) | Daron | Normal (Ridgepath → Ironport is 30 km, 3 h at 10 km/h; gap is 6 h) |
| sc-06 Lyra sends a message | Y3 M1 D2 08:00–10:00 (520320–520440) | Lyra | Normal |
| sc-07 The dockmaster's ledger | Y3 M1 D2 12:00 (520560) | Daron | Normal |
| **sc-08 MISTAKE 1** | Y3 M1 D2 10:00 (520440) | Lyra | **Double presence** |
| **sc-09 MISTAKE 2** | Y3 M1 D2 13:00 (520620) | Daron | **Impossible travel** |
| **sc-10 MISTAKE 3+4** | Y3 M1 D4 08:00 (523200) | Cress | **Dead character + item used after destroyed** |

## Planted continuity mistakes

### Mistake 1 — Double presence (sc-08)

- **Rule:** Double presence
- **What the data says:** Lyra is in Ashvale at world time 520440 (sc-06, mom-06-b) and simultaneously in Omel at the same world time 520440 (sc-08, mom-08-a).
- **Why it's wrong:** A character cannot occupy two locations at once.

### Mistake 2 — Impossible travel (sc-09)

- **Rule:** Impossible travel
- **What the data says:** Daron is last placed in Ironport at world time 520560 (sc-07, mom-07-a), then appears in Ashvale at world time 520620 (sc-09, mom-09-a).
- **Gap:** 520620 − 520560 = **60 minutes**.
- **Shortest route:** Ironport → Ridgepath Pass → Ashvale = 30 + 30 = **60 km**. At Daron's 10 km/h that takes **360 minutes**.
- **Why it's wrong:** 60 min is less than the 360 min Daron needs to cover the distance.

### Mistake 3 — Dead character reappears (sc-10)

- **Rule:** Dead or gone
- **What the data says:** Cress receives a DEATH event at world time 520080 (sc-04, mom-04-b). Cress then appears at world time 523200 in Omel (sc-10, mom-10-a).
- **Why it's wrong:** A character with a DEATH event cannot have later appearances (sc-10 is not flagged `flashback` or `dream`).

### Mistake 4 — Item used after being destroyed (sc-10)

- **Rule:** Item custody
- **What the data says:** Daron's Blade receives a `destroyed` ItemEvent at world time 520080 (sc-04, mom-04-b). At world time 523200 (sc-10, mom-10-a) the same sword has a `used` ItemEvent.
- **Why it's wrong:** A destroyed item cannot be used in a later scene. The item-custody rule flags it as an error.

### Mistake 5 — Impossible action given missing arm (sc-07)

- **Rule:** Trait conflict — impossible action
- **What the data says:** Daron loses his left arm at world time 520080 (sc-04, mom-04-b; TraitChange `trait-daron-leftarm-missing` gains). His right arm was already missing before the story began (`trait-daron-rightarm`, no validFrom/validUntil). At world time 520560 (sc-07, mom-07-a) Daron performs the action `writes`.
- **Verb requirement:** `writes` needs `right-arm:functional` OR `left-arm:functional`.
- **Why it's wrong:** Both of Daron's arm traits are `missing` at world time 520560 — neither alternative is satisfied.

### Mistake 6 — Hair colour changes with no trait-change event (Lyra)

- **Rule:** Trait conflict — appearance contradiction
- **What the data says:** Lyra has two `hair-colour` traits: `black` (validUntil: 521000) and `bronze` (validFrom: 521000). Their windows are adjacent, but no TraitChange event is recorded at world time 521000 in any scene moment.
- **Why it's wrong:** A transition between two values of the same trait key requires a TraitChange event to record when and where it happened. Without one, the change is unexplained.
