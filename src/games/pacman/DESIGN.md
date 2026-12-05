# Pac-Man design

[Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md)

## 1. Concept and tone

Clear the maze under pursuit. The four seasons vary the setting and pace. Hell turns the chase into a fight with weapons. Station B-7 turns it into a breakout. The player should be able to read an enemy's intent and keep moving under pressure.

## 2. Heroes and controls

The profiles are Pac-Man (Blitz, a blue squirrel) and Ms. Pac-Man (Kira, a pink kitsune). Both play every world. Their energizer powers differ on seasonal levels. The Rebel skins are the default. Fruit and Vessel are alternate looks available through the development panel.

| Input          | Action                                                           |
| -------------- | ---------------------------------------------------------------- |
| Arrows or WASD | Steer                                                            |
| Enter          | Start or resume                                                  |
| F or Shift     | Spend an ability, fire a weapon or send the station escape pulse |
| Space or P     | Pause                                                            |
| M              | Toggle sound                                                     |
| H              | Switch hero in the menu or on game over                          |

Turns can be buffered. The hero can reverse immediately and cut corners ahead of ghosts. Touch players can steer by swiping or enable a floating stick. The HUD action button serves the same role as F or Shift. READY ends on its timer. Sound and graphics settings persist in the browser. The in-game interface supports English, Russian and Spanish.

## 3. Run structure

- A run starts on level 1 with three lives. Score and lives carry across levels. The first score-based extra life arrives at 10,000 points, then every 30,000.
- The seasonal order is summer, autumn, winter and spring. The four seasonal maps play in order in the first cycle and shuffle in later cycles. Each cycle uses all four maps, with no immediate repeat at a cycle boundary.
- Every fifth level is a boss stage. A run's seed picks between Hell and B-7, and consecutive boss stages use different worlds. Boss stages leave the seasonal cycle in place.
- Level 7 contains the secret arcade entrance. Leaving the arcade resumes the run on the next main level.

## 4. Seasonal rules and maze layout

Dots score 10 points and energizers score 50. Eating all the food clears the board. A clean clear earns a bonus. Contact with an active enemy costs a life outside the hero's defensive states.

- **Blitz-Time.** An energizer slows the maze while Blitz moves faster. Passing through active ghosts marks them. When the power ends, Blitz snaps and the marks detonate together, briefly stopping those ghosts.
- **Kira's overdrive.** Touching a ghost under power hypnotises it. A hypnotised ghost with enough reachable food becomes a feeder. Otherwise it hunts another ghost if one is available. Touching a new target transfers the hypnosis. A ghost that wakes on its own becomes briefly enraged.

### Maze rules

The editor's target layout is 25 columns by 27 rows, with a void border around the hull. Keep the walls mirrored left to right, the corridors one tile wide and the walls thin. Avoid dead ends, isolated wall tiles, 2 × 2 floor squares and wall masses bigger than 2 × 2. The standard layout puts the lair in the middle, its entrance above it, the fruit below it, the hero near the bottom centre and the energizers in the corners. Aim for roughly 245–275 dots and long corridors near the top and bottom.

Tunnels join two cells with the same token. Side pairs share a row. Vertical pairs share a column. The maze editor checks layout conventions and highlights affected cells. The game's maze validator checks essentials such as token counts, paired tunnels and reachability.

## 5. Bonuses and abilities

Two fruit windows open at 70 and 170 dots on a seasonal level. The hero and level determine the fruit order. On level 7, eating or hypnotising Blinky, Pinky, Inky and Clyde in that order opens the lair and reveals the secret arcade entrance.

### Abilities

A seasonal level can spawn one token. A collected ability stays in the slot through a death on that level and expires on leaving the level. Activating it during a hero's energizer power is refused and preserves the charge.

| Ability | Effect                                                                                    |
| ------- | ----------------------------------------------------------------------------------------- |
| Echo    | Sends wisps to eat dots and fruit. Active ghosts destroy them.                            |
| Mask    | Gives temporary safety from contact and sends chasing ghosts to their corners.            |
| Shock   | Chains through nearby active ghosts to stop them briefly. They remain dangerous to touch. |

Tuning lives in [abilityConfig.ts](config/abilityConfig.ts).

## 6. Seasons

The same meadow painting system supports four palettes, scenery sets and seasonal food. Weather comes in after half the dots and night after three quarters. Both sit behind the food and actors so the path remains readable.

| Season | Pellet        | Energizer        |
| ------ | ------------- | ---------------- |
| Summer | Popcorn puff  | Starfish         |
| Autumn | Eyeball candy | Jack-o'-lantern  |
| Winter | Snowball      | Snowflake bauble |
| Spring | Cherry petal  | Temari ball      |

## 7. Hell

Both heroes fight Blinky with three local HP. Losing them drops the hero into the abyss and advances the run. On victory, the heart and exit offer two ways to finish. The heart also grants a life.

Blinky has 1,500 HP and changes phase at 1,000 and 500. He opens with a lava dash and burning corridors. Later phases add the seals, pull, cross and void hazards, followed by the phantom pincer, eruption, blink and Fanged Imps. Ash and night follow phase progression. Attack cues must make the danger and escape route readable.

### The fight, redesigned

Food charges the held weapon, and collected food regrows away from the player. A fresh weapon starts empty. Spending charge permanently burns that part of its capacity. When the capacity is gone, the hero drops the spent weapon. Weapon pickups appear one at a time while the hand is empty. A medkit can spawn when hurt and restores one HP.

At each phase threshold, Blinky bursts into four ghosts, the floor refills and corner energizers appear. The fight pauses for up to 18 seconds of ghost chase with weapons disabled. Eating all four ends the split early, stuns Blinky when he reforms at the core, and gives the hero a charged weapon. Eating fewer deals damage per ghost.

| Weapon       | Use and feedback                                                                                                                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Berserk      | Charged segments pay for rushes. A rush during a live attack can counter for extra damage and protection. Normal rushes use a red wake, counters use gold lightning, and both start from a cyan core.                 |
| Sting (Жало) | Holding fire sends cyan plasma needles down corridors. Impacts distinguish the boss, walls and imps. A spent rifle bounces and vents steam.                                                                           |
| Maw (Жерло)  | A full meter pays for a stationary charge and a green orb. The orb deals 400 base damage to a stunned boss and 150 on a glance. The detonation lights the actual tracer corridors, with a wider effect on a full hit. |
| Medkit       | The case appears in a rose implosion. Two pulse rings and rising crosses follow the hero on pickup.                                                                                                                   |

Exact timings, damage and pickup weights are in [DoomBalance.ts](logic/doom/DoomBalance.ts).

## 7a. Station B-7

Avoid the squad, collect food and open the exit. The station has its own health and recovery rules. The centipede creatures use vents, imitation food and coordinated ambushes. Their tells give the player time to react.

1. **Routine.** The top deck is sealed and most of the squad is contained.
2. **Emergency.** A food or time threshold triggers the breach. The squad emerges and the relay on the top deck becomes the goal.
3. **Hive.** Activating the relay enables the full squad and allows the hatch to arm after enough food is collected.
4. **Escape.** Reach the console, then follow the lit route to the hatch while the squad breaks out. The first contact triggers a protective pulse. A second restarts the chase from the console. The action button sends a limited vibration down the corridors to stun pursuers.

The board stays readable through every act. Emergency lights, lacquer and the black parasite show the takeover. See [StationRun.ts](logic/station/StationRun.ts) and [StationEscape.ts](logic/station/StationEscape.ts).

## 7b. The Zone

An unwired boss prototype. Its design reinforced a rule for live worlds: keep the chase moving and the maze readable.

## 7c. The Net

An unwired boss prototype. Hell still uses its shared `DronePack` for the split. A future boss world needs its own objective and a viable escape from pursuit.

## 8. Secret arcade

Three short rounds use pixel art, a CRT treatment and synthesised audio. Both heroes use classic frightened-ghost rules, with a separate pool of three tries. The rest of the run keeps its lives. There is a short intermission after round two.

## 9. Feedback and effects

Use silhouette, direction and colour to show what will hit and when. Keep pickups distinguishable from ordinary food. Tie impact effects to the real action and geometry. Reserve large cues for a phase change, major hit or important objective.

## 10. Flow and screens

The menu opens on the first world. READY leads into play, and can follow a death or a level change. Seasonal deaths shatter and rebuild the board. A seasonal clear turns the world into the next one, while the secret arcade has its own transitions. Pause resumes the same state and the game auto-pauses on focus loss.

## 11. Audio

The seasonal levels use shared sound effects and FM-synth pellet tones. The arcade synthesises its own cues, and the station has dedicated cues. See [OST.md](OST.md) for music routing, asset conventions and the soundtrack briefs.

## 12. Art direction

- Draw the scene and effects in code. Keep actors readable at board scale with a clear outline, directional poses and short, deliberate squash and stretch.
- Default Rebels use distinct movement and power cues: cyan echoes and marks for Blitz, pink tail and hypnosis effects for Kira. Keep these profiles recognisable across world variants.
- Give each boss an original maze and a full surrounding scene. Use a dominant palette with restrained accents, top-left light and grounded shadows. The corridor should read through night, weather and effects.
- Hell uses foundry walls, dark recessed grates, ember food, flesh and heat. Keep the brightest effects close to attacks, pickups and the lair.
- B-7 uses industrial lighting, dark lacquer and a black parasite. Shift the materials and lamps with the act while preserving wall, floor and route contrast.
