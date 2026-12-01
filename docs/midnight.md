# Midnight companion

Midnight is Hailey's bound companion and follows on her right from the start of each run. Midnight starts at rank 1 of 10, gains one rank per player level, and reaches rank 10 when Hailey reaches level 10. See [Bound companions](companions-and-ron.md).

## Behavior

Midnight walks at 260 pixels per second toward living enemies within 200 pixels of Hailey and returns when more than 280 pixels away. She starts a swat within 42 pixels. The attack hits 240 ms into the 480 ms swat with its aim locked when the swing begins.

At rank 1, the swat deals 208 damage before loadout bonuses and reaches 65 pixels in a 120-degree arc. Each new rank adds 32 damage and 3 pixels of reach. The arc widens to 180 degrees at rank 5 and covers the full circle at rank 10. The cooldown is 850 ms from the start of the swat at every rank and ignores attack-speed buffs. The shared defeat gate prevents overlapping attacks from duplicating kills or XP. Pause freezes her movement and attack. A new run resets her to rank 1.

Balance values and rank scaling live in `src/game/config/balance.ts` and `src/game/config/midnightSwat.ts`. Midnight participates in foreground-foliage fading and ground-shadow rendering. The pause menu lists her current swat effects.

## Artwork and prompts

Final project asset: [midnight-spritesheet-source.png](../src/assets/sprites/midnight-spritesheet-source.png).

Created using the built-in image-generation tool. Midnight's supplied photograph was visually inspected to describe her green eyes, caramel right forehead/cheek, darker left face and muzzle, black lower legs and subdued tortoiseshell coat. The successful generation used Mystery's existing sprite sheet as a style reference plus that written marking description; the tool could not read the large original photo file directly. The photograph and unused initial draft remain in ignored local artifacts, not the game bundle.

The generated transparency preview contained a painted checkerboard. A second built-in edit replaced it with a magenta matte. The game decodes that matte once during loading, detects actual sprite gutters, and aligns feet through frame metadata. This preserves the generated cat pixels without a checkerboard, clipped neighboring frames, or per-frame stretching. Left-facing artwork has its own frames to retain asymmetric coat details.

### Sprite-generation prompt

Use case: stylized-concept. Production sprite atlas of MIDNIGHT, a female tortoiseshell cat. The supplied reference is Mystery's existing sprite art, for matching style, proportions, perspective and detail density ONLY. Midnight is a different real cat whose photo has been inspected: follow the detailed coat description below closely. She is noticeably darker and less orange-speckled than Mystery. Her right side of the forehead/face (viewer LEFT when facing forward) is warm caramel; her left side (viewer RIGHT) is mostly black. Her broad black nose bridge and black muzzle are especially distinctive. Her chest is mostly black with a narrow uneven mottled tan band and sparse tan flecks. Her body has subdued brindled patches, with black paws. Match that small crisp outlined pixel-art woodland RPG cat, not a large-headed cartoon. Midnight has green almond eyes, black fur with finely mottled caramel/gold patches, a prominent caramel blaze across her right forehead, eye and cheek (viewer LEFT in the front photo), a blacker left forehead, eye and cheek (viewer RIGHT), a black nose and muzzle, mostly black lower legs, warm flecks on her chest. No collar or clothes. Preserve this face asymmetry across all poses. ONE atlas, exactly FOUR COLUMNS by EIGHT ROWS, 32 isolated full-body sprites at identical scale, a perfectly regular grid with equal square cells and generous transparent gutters. Portrait canvas aspect ratio 1:2. Actual transparent alpha background, no painted checkerboard, no text, no labels, no shadows, no cell dividers. First four rows: four-frame WALK cycles facing DOWN toward viewer, RIGHT, UP away, LEFT. Last four rows: stationary four-frame front-PAW SWAT cycles facing DOWN, RIGHT, UP, LEFT. Each walk row alternates paws with consistent body size and foot baseline. Each swat row has ready pose, raised forepaw, strongly extended forepaw striking forward, recovered pose. Hind feet planted, torso stationary. No jumping, lunging or pouncing. Each of the four frames in a row faces the same direction. All ears, tails and extended paws fit comfortably in their cells.

### Background-edit prompt

Edit this sprite atlas. Change ONLY its background: replace every light gray/white checkerboard square and all empty space with a perfectly uniform solid chroma-key magenta #FF00FF (RGB 255,0,255). Opaque magenta is intentional for game-engine transparency keying; do NOT draw a checkerboard or white/gray halo. Preserve all 32 cat sprites, their exact poses, pixel style, black/caramel fur, green eyes, positions, sizes, and the four-column/eight-row layout. Do not repaint cats or add any details. No text, no border, no shadows. Output the same portrait 1:2 composition. Keep a clear magenta gutter between all cells, without clipping ears, paws or tails.

## Review and checks

- `?review=midnight-sprites`: all four walking and four swatting animations, plus a size comparison with Mystery.
- `?review=midnight&character=hailey`: isolated companion combat.
- `?review=companions`: both cats together. Append `&character=hailey` for Hailey.
- Companion review controls exercise movement and game over; restarting begins an ordinary run. All fixtures are development-only.

Run `npm test` or `node tests/run.cjs` for tests covering companion binding and growth, swat timing, arc targeting, cooldown, and shared kill accounting.

Historical artwork verification included inspecting all four walk and swat directions after correcting frame gutters and comparing paused screenshots from the two-cat review.

Local screenshots: `artifacts/screenshots/midnight-upgrade.jpg` and `artifacts/screenshots/midnight-gameplay.jpg`.
