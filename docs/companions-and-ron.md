# Bound companions, and Ron the Festive Bard

## Companions belong to a wanderer

Each wanderer travels with one bound companion from the first step of every run.

| Wanderer | Companion | What it does | Attack cooldown |
|---|---|---|---|
| Nick (wizard) | Mystery | Pounces on whatever comes near | 1,100 ms from the end of the pounce chain |
| Hailey | Midnight | Swats a whole arc of foes flat | 850 ms from the start of the swat |
| Sheldon | Frankie | Circles overhead and stoops on the unwary | 1,700 ms per bird from the end of its dive |
| Ron | Tobias | A bluefin tuna who swims through the air and torpedoes trouble | 1,450 ms from the end of the dart chain |

The binding lives in `COMPANION_BY_CHARACTER` in `src/game/config/companions.ts`, and each
character definition carries its own `companionId`.

### They grow on their own

Every companion starts at rank 1 of 10. The companion's rank matches the wanderer's level
through level 10 and stays at rank 10 for the rest of the run. Growth is automatic, including
when the wanderer skips an upgrade choice. Attack cooldowns stay fixed across ranks and ignore
attack-speed buffs.

- **Mystery** can hit two targets per chain at rank 1 and up to five from rank 5 onward. Feral
  Frenzy at rank 5 and Bloodlust at rank 10 improve her chained damage.
- **Midnight** swats harder and farther with each rank. She sweeps a wider arc at
  rank 5 and hits all around her at rank 10.
- **Frankie** starts with one buzzard and adds a bird at ranks 2, 4, 6, and 8. Gale Stoop
  adds splash damage at rank 5. Skypack Frenzy raises the feather damage cap at rank 10.
- **Tobias** hits harder with each rank. Tidal Wake adds splash damage at rank 5, and Leviathan
  Surge lets him chain darts at rank 10.

The HUD shows the current rank out of 10 and fills one pip per rank. Hover over the badge for
the next growth level and current effects. The level-up panel announces each rank gained during
the run, and the pause menu lists the companion's current effects and attack cooldown.

## Ron, the Festive Bard

A travelling performer with a ribbon staff, on the roster from the first run like every other
wanderer, and playable with either weapon.

Ron is the only wanderer who can learn these three, and he cannot learn anyone else's:

- **Ribbon Sweep** — a wide arc toward the nearest foe, damaging and throwing them back.
  Awakens into **Ribbon Cyclone**, a full circle with a trailing echo, and ascends to
  **Aurora Sweep**.
- **Inspiring Shout** — a rally that raises his attack and movement speed for a few seconds.
  Awakens into **Rally Anthem**, which also blasts nearby foes on the opening note and mends
  him while it lasts, and ascends to **Grand Finale**.
- **Dizzying Flurry** — a staff spin that beats on everything close by. Awakens into
  **Dizzying Vortex**, which drags foes inward and slows them, and ascends to
  **Carnival Maelstrom**.

The gating list is `CHARACTER_ONLY_ABILITIES` in `src/game/config/abilities.ts`. Adding a
wanderer-specific ability is a matter of adding one entry there.

### Tobias

Tobias cruises a slow figure of eight beside Ron, bobbing as he goes, then torpedoes the
nearest foe within 300 pixels and drifts back. Because he swims through air rather than water,
he trails curls of stirred air instead of bubbles, and his shadow stays on the ground while his
body rides above it. The behaviour is in `src/game/core/TobiasSwim.ts` with no Phaser in it, so
it is testable; `src/game/entities/TobiasCompanion.ts` only draws it.

## Everyone is on the roster

No wanderer is bought any more. `characterUnlocked` is true for every known id, and the three
Staffing Company listings are granted as owned ranks in `emptyMarketProfile` and in the save
migration. Keeping the listings in the data (rather than deleting them) means saves that already
paid for Hailey or Sheldon still validate, and the shop shows the roster as owned instead of
standing empty. Weapons and cosmetics are still bought.

## Art

Both sheets are generated, in the same way as the deer and the armadillo:

```bash
python scripts/build_ron_bard.py
python scripts/build_tobias_tuna.py
```

Ron's sheet matches the Code Wizard layout exactly: 8 columns by 8 rows of 192px cells, with
row 0 the idle and rows 1 to 7 eight-frame stride cycles. Tobias is 6 by 2 cells of 192px, row
0 the cruising swim and row 1 the dart.

## Dev review pages

- `?review=ron` drops Ron into a ring of tough foes with all three skills at rank 5. Add
  `&rank=10` to see the ascensions. Tobias comes along, since he is bound to Ron.
- `?review=frankie` and `?review=companions` still work for the other companions.

## Tests

`tests/companions.test.cjs` covers the binding, rank growth from level 1 to the level-10 cap,
the flock size curve, and Tobias's hunt. `tests/ron.test.cjs` covers the ability gating and
each of the three skills, base and awakened.
