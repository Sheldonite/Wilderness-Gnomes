# Wilderness Gnomes • One more run

**Design proposal, December 14, 2026**

**First playable goal** — A player discovers a trick by accident, pulls it off on purpose, then starts another run to try a different idea.

> I left a trail of mushrooms behind me. When I doubled back, a firefly lit one and the whole trail went up under the squirrels. Next time I want to line that up with the Chief’s charge.

That is the moment I would build the next update around. Keep the woodland humor, the random draws and the short gaps between decisions. Give players more ways to use what they happened to find.

## Why start with combinations?

I replayed the opening with the faster upgrade system. A focused build has a powerful advantage. If you own just one eligible ability, every ordinary instant chest advances it. Learning another ability splits those odds. The game already rewards specializing with a transformation at rank 5. Give players an equally exciting reason to experiment.

| Opening card strategy | Runs | Ability awakened before 60s | Chief defeated by 90s |
|---|---:|---:|---:|
| Focus after one pick | 6 | 5 | 6 |
| Try three picks before focusing | 6 | 3 | 2 |
| Seek seven different abilities | 6 | 0 | 2 |
| Take the first card shown | 12 | 2 | 6 |

**The most consequential rule is when combinations start working.** In 20 of 30 starts, players owned both halves of at least one of the three proposed pairs before the Chief. Requiring either half to reach rank 5 first would reduce that to 6 of 30. Start the interaction as soon as both are learned. Let awakening change its scale.

Keep all card and chest rolls unchanged during this experiment. No favorites, recipe targeting, hidden boosts to missing ingredients or extra selection screens. Preserve the six seconds of gameplay between menus, ten after milestones, and grouped level-ups. A player can still win by specializing.

## 1. Make the first combination worth chasing

Build **Foxfire** first, using Firefly Orbit and Spore Trail. Both are available to every wanderer with every starting weapon.

| Moment | What the player sees and does |
|---|---|
| A card would complete the pair | One line on that card reads “Foxfire • Fireflies can ignite your mushrooms.” If a chest completes it, put that line in the pickup notice. |
| The player runs past a pack | Each mushroom gets a bright cap after 0.35 seconds. A firefly crossing the patch while a foe is within 90 pixels ignites it. An empty patch stays ready. |
| The player doubles back | The first pop lights up to two nearby mushrooms in sequence. A short rising sound follows the trail. Each patch can light once and keeps its normal damage afterward. |
| Either ability awakens | The chain can reach five mushrooms. Hunting fireflies can carry the spark to an occupied patch, so players can lead enemies toward an old trail. |
| One ability ascends and the other has awakened | Once per eight seconds, a successful chain sends a visible wave back along the trail. This is the late-game payoff for an unusually strong run. |

**Starting numbers for testing.** Try 120 ms between pops, 190 pixels between linked patches and one ordinary firefly hit of bonus damage per pop. Limit a target to two bonus hits per chain and a boss to one. Mark all participating patches before applying damage. Mushrooms spawned by kills cannot join the same chain. Keep enemy attack warnings visible above the effect. Reduced motion gets bright caps and a short color change.

This looks promising in the existing game. In 15 starts the pair was owned before the Chief. With a 350 ms delay, **12 of those 15** had a firefly cross a patch with a living enemy nearby before 60 seconds. The check observed positions without adding damage. Whether players notice the cause or enjoy repeating it is the next test.

### Add two more only after players understand Foxfire

| Abilities | New decision | Limit |
|---|---|---|
| Acorn Shower + Barkskin Ward | A falling acorn leaves a glowing shell for three seconds. Run into the impact zone to recover two seconds of Ward recharge, or stay safe. | One shell per main impact while a charge is missing. Shards never drop shells. No automatic collection. |
| Woodland Magnet + Bramble Snare | Eight collected crystals light up a snare. Dash through it to pull nearby small enemies into the thorns. Save the dash for escape or spend it to gather the crowd. | Store one charge. Keep it until a live snare is crossed. Bosses stay in place. |

The three pairs reward different movements. One asks you to double back, one to venture into danger, and one to time a dash. Keep each base ability useful alone. Give the player a clue when the second ingredient appears and let the forest demonstrate the result.

## 2. Give the woods a surprise of their own

Players who miss every pair still deserve a memorable first minute. Test a small, optional clearing using the same rules as one combination. In the first version, a lantern and three wild mushrooms sit just off the player's path. Step by the lantern and it releases fireflies. The player can lure a pack through the clearing and try Foxfire once with any build. They keep their original abilities.

| Active play | Intended rhythm |
|---|---|
| 0–15 seconds | Gather crystals, see the companion in action and make the first choice. Preview what rank 5 will do on early cards. |
| 15–35 seconds | Fade the completed Woods Waking badge after its reward. A glow at the edge of the screen invites a detour toward the clearing. Leave the route optional and reachable. |
| 35–55 seconds | Give the player a crowd to use the trick on. Keep the existing elite around 45 seconds. Avoid an extra reward menu or a second competing banner. |
| 60 seconds | The Squirrel Chief arrives. Let his charge warning take priority. Reward a well-timed dodge with a clear view of his existing vulnerability window. |
| First eight seconds after victory | Let the player sweep up XP and try their new power against lighter opposition. Keep the next boss countdown running. |

Once the clearing works, randomize its location and which of the three interactions it demonstrates. Use a separate random draw for scenery so it cannot steer upgrade rolls. In later stretches, hold new hostile events while any boss is active and space them out afterward. The current event clock can schedule an elite and a stampede together at two minutes.

**A rare story to tell.** Later, replace an occasional ordinary stampede with a moonlit herd. A silver trail behind the last deer gathers loose crystals as you follow it. Make the sight striking and the reward optional. Keep essential abilities and progress available on every run.

## 3. Let the player feel the power curve

**From the first kill.** Keep the existing hit flash, gold particles and rising crystal notes. When a whole pack falls together, combine the defeat sounds into one satisfying chord. Draw Chain Lightning between the targets it actually hit. Keep ordinary damage numbers quiet enough that a boss warning is always easy to see.

**After the Oven.** Use the existing relic choices to change what a build can do. Try one spectacular interaction per relic after the three basic pairs work.

| Relic | Example payoff |
|---|---|
| Stormcall | If lightning hits a mushroom patch, the strike races down the trail and forks into nearby enemies. |
| Crownfire | The fire ring lights any bramble it touches. The snare burns until it expires, making a second place to lead a crowd. |
| Phoenix Heart | A healing pulse sends a copy of your Ward’s leaf burst outward if you have Living Bark. It spends no leaves. |

Keep each relic strong on its own. Show the interaction on the existing card only when it applies. Let an original relic cast trigger a bonus once. Bonus hits cannot trigger more relics.

**In Encore.** After Siltbeak, try one short stampede of fragile enemies in place of a regular event. Give a finished build room to clear a screen in seconds. Follow it with a readable dodge challenge. Measure frame time on the busiest build before increasing the crowd cap.

## 4. Make the next wanderer feel like a different game

Let each companion teach a different habit by companion rank 5. This happens automatically with player level. Try one interaction per wanderer and keep the current identities and equipment.

| Wanderer | Companion move to prototype | What the player learns |
|---|---|---|
| Nick and Mystery | A pounce briefly marks its landing. Aim a spell through the mark to echo it at the next foe. A sword swing reaching the mark sends the same echo. | Line up a shot with the cat’s leap. |
| Hailey and Midnight | Sprint past Midnight just after a swat to make her sweep back through pursuers once. | Weave past the cat instead of running straight away. |
| Sheldon and Frankie | Pick up a feather to call a coordinated dive at that spot. Keep the existing feather bonus. | Wait for a crowd to reach a feather before collecting it. |
| Ron and Tobias | Cross the tuna’s wake to charge an encore of his next splash at the crossing point. | Predict where the crowd will be when Tobias lands. |

Give each move a visible cue and a recovery time. Test each with Spell Charm and Briarblade Sword before filling out the other three weapons. Ron already has three exclusive abilities, so check that his regular combinations remain attainable.

## 5. Give every ending a reason to try again

Keep **Wander again**, **Choose a wanderer** and **Visit Market Day** visible together, above the damage breakdown. Focus Wander again with protection against a held key. A retry already keeps the character and weapon. Keep fresh rolls, a deliberate click or press and a clear way home.

Use one highlight and one useful clue drawn from the actual run. A close loss to the Chief could read like this.

> **Foxfire caught 11 squirrels in one chain.**
>
> The Chief had 12% health left. Lead his charge back through your mushrooms.

Only show a specific killing move once the game records it reliably, including the Autumn Hourglass rewind. Keep a story victory visible if the player later falls in Encore. Test the actions at 1366 × 768 and on a narrow touch screen with a full damage list.

Build on **Wren’s Treasure Journal**. Show a sketch after seeing a pair and fill it in when the player actually triggers it. Add the best chain, first awakening and a boss feat. Leave one clue about something the player has nearly discovered. A cosmetic for any three different feats gives progress across unlucky runs. Keep old discoveries and wallet balances intact. No daily obligations or penalties for taking a break.

## Build order and decision points

| Order | Playable change | Move on when… |
|---|---|---|
| 1 | Keep a center hit for Split Charm, give Firefly ranks 6 and 8 a real benefit, and describe Ward as contact protection. Polish hit feedback and make replay visible. | A stationary target at 400 pixels still gets hit after the split, both ranks show a measurable change and retry needs no scrolling. |
| 2 | Add Foxfire, its card hint and a development scene that starts with both skills. Test it separately from balance changes. | In a short usability check, at least four of five players who see the effect can explain it and three can repeat it deliberately. If they miss it, improve the cue first. |
| 3 | Add the clearing, Chief pacing and post-boss relief. Test one change at a time. | People change course voluntarily, can explain the detour and can still read the Chief’s charge. |
| 4 | Add the other two pairs, then the four companion moves. | Players describe different approaches with different characters. Compare focused and mixed builds on new seeds before expanding the pool. |
| 5 | Add the journal, rare herd and late-game payoffs. | Players can name something they want to try next. Long runs keep clear attack warnings and stable frame times. |

### How to judge “one more run”

For the replay test, split new players between the current game and the prototype with the same starting unlocks. Give both groups the same open-ended play window and permission to stop. **The main measure is the share who voluntarily start a second run after their first ends.** Record how many had time to finish, then check who starts a third run, how many change strategy, and which moment they remember. Ask questions after the decision to replay. Treat small samples as a signal to investigate.

Keep the first-minute menu count near or below the recent median of seven on the same scripted starts. Watch early deaths, time to defeat the Chief, and the number of distinct viable builds. If retries climb while fights get much shorter or everyone chases one pair, retune the bonus and test again. A 10/10 rating has to come from players.

### Implementation map

- Put pair eligibility in one shared rule used by [the card UI](../src/game/ui/UIManager.ts) and [ability simulation](../src/game/core/AbilitySimulation.ts). Trigger from actual contacts, handle instant chest acquisition, and route damage through [CombatResolver](../src/game/core/CombatResolver.ts) once. Verify both pickup orders, both awakenings, pauses, death, restart and heavy crowds.
- Coordinate [woodland events](../src/game/systems/RunEventSystem.ts) with [boss scheduling](../src/game/core/BossSchedule.ts) in [GameScene](../src/game/phaser/scenes/GameScene.ts). Use the live [balance settings](../src/game/config/balance.ts) for timings. The older boss notes list different event times.
- Extend [MarketProgress](../src/game/core/MarketProgress.ts) and [Wren’s journal](../src/game/phaser/scenes/MarketScene.ts) with optional discovery fields. Keep practice runs separate and settle each real run only once.

### What the numbers mean

[The 30-run log](replayability-runs.csv) comes from the local game with the upgrade changes, using Nick, Mystery, Spell Charm and no purchases. Six starting seeds were replayed with each of three card strategies. Twelve different seeds took the first card shown. The first three strategies favored specific skills including Firefly Orbit. Movement sought pickups and dodged threats at 60 simulation steps per second. Runs ended at defeat or 90 seconds of active play. These samples measure opportunities and timing. They cannot tell us how fun the game feels or predict how often a real player will retry.

In the log, `stack`, `sample`, `spread` and `first` correspond to the four table rows. Times are in seconds. Blank times mean the event did not occur within the stated window. I replayed the 15 qualifying Firefly and Spore runs with a position check and verified that the upgrade histories matched. For each patch age threshold, `touch` counts distinct patches touched by a firefly before 60 seconds. `foe_near` counts those touched with a living enemy center within 90 pixels. Blank counts mean the pair was absent. The checks allowed repeated contact until a foe was near. No bonus damage, chains or new rewards were active.
