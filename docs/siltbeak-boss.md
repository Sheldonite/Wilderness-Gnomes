# Siltbeak, Keeper of the Crossing

Siltbeak is a giant heron who guards an old crossing. King Rumbles' last roll knocks the sluice open. If the player chooses **Keep wandering** after the victory, 60 seconds of active play bring them to Siltbeak. He steps out of the reeds with a lantern hanging under his throat.

The fight revolves around one trick. **Stand on a marked mud patch until Siltbeak commits to a jab, then step away.** His bill sinks into the mud and he has to pull it free. The player earns a longer attack window by deciding where the strike lands.

## Fight plan

Place the fight in an open clearing with a shallow-water edge and three walkable mud patches outlined by pale cypress roots. Put the patches a few strides apart around the first engagement area. Their positions stay fixed throughout the fight. Siltbeak can follow a player who leaves the clearing, and the player can kite him back to the patches. Keep regular enemies in play and suspend timed set pieces while the boss is active, as with existing bosses.

| Move | What the player sees | How to respond |
| --- | --- | --- |
| **Silt Jab** | Siltbeak plants both feet and draws back his neck. A ring 44 world px in radius marks the player's position, freezes, and stays visible for 0.7 seconds before impact. The ring shows the hit area. | Step out of the ring. If its center lands inside a mud patch, Siltbeak is stuck for 2.2 seconds and takes 30% more damage. A strike on plain ground leaves a 0.8-second recovery. |
| **Backwash** | Siltbeak spreads both wings. Two parallel strips fill with moving water after a 1.0-second preview. The clear lane between them is at least 120 world px wide. | Move into the center lane or beyond either outer edge. Backwash hits once and clears before the next windup. |

Above 40% health, alternate Jab → Jab → Backwash. Give the player a clear first look at the jab near a patch. At 40% and below, play one sharp croak and turn each Jab turn into a pair of separately aimed strikes. Each strike gets the full 0.7-second warning. A successful snag cancels the remaining strike in the pair and puts the boss directly into the longer recovery. Siltbeak remains damageable throughout the fight, including by auto-attacks and companions.

## Starting balance

- **Health** starts at 38,000 and gains 1.5% of that total per player level above 1. Siltbeak spawns with 51,680 health at level 25. Playtest for a 75–110 second fight with a build that can beat Rumbles.
- **Damage** starts at 12 for Jab, 8 for Backwash, and 7 for contact. The player's level at spawn adds 1.25% per level above 1, up to 30% at level 25. The bonus lasts for the fight, and the Encore 3× multiplier and market modifiers apply to the scaled damage.
- **Reward** is 500 XP and the existing purple-and-gold relic chest on dry land. Use the ordinary boss-chest fallback if the player has exhausted the relic pool.
- **Progression** treats Siltbeak as a one-time fight after the story victory. On defeat, start the next one-minute countdown for Oven Encore 1.

## Model and sprites

![Siltbeak standing upright, coiling his neck, and striking a mud patch](siltbeak-concept.png)

The upright pose needs a tall ivory S-neck, a long ochre bill, long reed-brown legs with broad toes, and a compact slate-blue body. Group the dark wing feathers into three or four broad shapes per wing. Keep the brass lantern close to the chest so it stays readable without breaking the neck outline. The illustration shows the idle, aiming, and snagged poses. Model the cypress roots as scenery.

Open the [Blender model](../artwork/siltbeak/Siltbeak.blend) and select the Siltbeak rig in Pose Mode. The timeline markers identify the seven motion clips. The rig has separate controls for the neck, wings, legs, and lantern. The walk uses baked foot targets.

The [game sprite sheet](../src/assets/sprites/siltbeak.png) has 160 transparent 192 × 192 frames with a shared foot anchor at (96, 166). It includes eight walking directions and two facings for each combat pose. The upright model is about 180 world px tall at game scale, with a 36 px contact radius. The game draws the jab and Backwash hit areas from the encounter's ground geometry.

The [Blender build script](../scripts/build_siltbeak.py) generates the model. Pass `-- --sprites` to bake the atlas as well, using Python with Pillow to pack the frames.

## Playtest

Use `?review=siltbeak` in the development build to spawn, enrage, or defeat Siltbeak on demand. Adjust fight values in the [boss config](../src/game/config/siltbeakBoss.ts). The [encounter](../src/game/core/SiltbeakEncounter.ts) checks for a walkable escape from Backwash at base movement speed before committing. If the first layout fails, it tries other headings and falls back to a jab when every layout fails.

## Concept art prompt

Generated with the built-in imagegen tool.

```text
Use case: stylized-concept. Asset type: one horizontal modeling reference sheet for Wilderness Gnomes, a top-down woodland action game. Design Siltbeak, Keeper of the Crossing, a giant blue heron from a moonlit marsh. Show the SAME full-body character in three equally sized, clearly separated gameplay key poses, left to right: upright idle with an elegant S-shaped cream neck and folded wings; stalking windup, tall legs braced, head pulled back low into shoulders, beak tilted toward the ground; committed jab with head and long neck thrust forward and down, bill tip planted in a small patch of dark mud marked with low cypress roots, wings partway raised for balance. All three face right in the same elevated three-quarter side orthographic view, with feet grounded on the same baseline. All three have the anatomically coherent heron silhouette: two long reed-brown legs with clearly separated broad toes, a compact rounded slate-blue body, overlapped folded wing shapes as dark indigo feather clumps, one bright amber eye, a long warm ochre spear-shaped beak and three swept back crest quills. One small brass lantern suspended under the throat from a short dark reed cord, fitted close to the chest and consistent in the three poses. Simple believable low-poly model forms painted in subtle gouache with coarse pixel-art-inspired color clusters, a readable outline at downsampled game size, warm ivory throat catching soft moonlight, matte materials. Use a light desaturated sage matte backdrop with generous margins and muted contact shadows. Keep wings visually secondary to the head and neck. Wide landscape image. No title, labels, text, borders or interface.
```

