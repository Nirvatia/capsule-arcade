# Pac-Man architecture

[Design](DESIGN.md) · [Roadmap](ROADMAP.md)

## Code map

| Area                        | Responsibility                                                                                                                                                              |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [core/](core)               | `GameMain` wires the game together. `Director` owns transitions between states, `StateClock` tracks their phases and `InputController` translates keyboard and touch input. |
| [engine/](engine)           | Frame loop, time control and the event bus.                                                                                                                                 |
| [config/](config)           | Movement, scoring, flow, UI layout and other tuning. Maze data and validation live in `config/mazes/`.                                                                      |
| [logic/level/](logic/level) | `LevelLoader` chooses the stage, builds a `LevelSession` and transfers run progress. `SeasonCatalog`, `MazeCycle` and `BossCatalog` define the route through the run.       |
| [logic/](logic)             | Actors, contact rules, bonuses, Hell combat, station escape and balance simulations.                                                                                        |
| [render/](render)           | `RenderPipeline`, world renderers, shared canvas layers, actor art, transitions and GPU passes.                                                                             |
| [ui/](ui)                   | Svelte screens and HUD, touch controls and the game's translations.                                                                                                         |
| [audio/](audio)             | `PacmanAudioPlayer` routes cues and world music. The arcade and station have synthesised sounds.                                                                            |

## Frame and level flow

The loop advances the active state through `Director`. `LevelLoader` owns the current `LevelSession`, which keeps per-level services and progress together. Level changes transfer run-wide values such as score, lives and the next extra-life threshold explicitly.

`RenderPipeline` selects the meadow, Hell, station or arcade renderer and passes it a `RenderFrame`. The renderer reads the frame to draw the board, actors and effects. The Svelte UI consumes a `HudSnapshot`. Logic drives audio and visual cues through events. The Hell renderer also drains the weapon effects queue. Render code should leave gameplay decisions with the simulation.

Use state transitions in `Director` for changes of flow. Put timed state phases in [flowConfig.ts](config/flowConfig.ts) and read their progress from `frame.flow`. READY expires on its own timer.

## World ownership

| World       | Rules and state                                                                   | Drawing                                                  |
| ----------- | --------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Seasons     | `logic/level/SeasonCatalog.ts`, `logic/actors/`, `logic/rules/`, `logic/bonuses/` | `render/seasons/`, shared actor and item views           |
| Hell        | `logic/doom/` with boss actions, weapons, pickups, split and balance              | `render/doom/`, including `mawArt` and `medkitFx`        |
| Station B-7 | `logic/station/` with squad, acts, infection and escape                           | `render/station/`, including `b7/` for the station scene |
| Arcade      | `config/arcadeConfig.ts`, routing and session state in `logic/level/`             | `render/arcade/` and the separate arcade HUD             |

Zone and Net are standalone prototypes. Hell and Net share [DronePack](logic/actors/DronePack.ts) and its [tuning](config/droneConfig.ts). Both prototypes and Hell use the [seeded generator](engine/seededRandom.ts).

## Rendering and assets

- Canvas2D draws the game. WebGL2 passes such as the decay effect operate on the canvas image while active.
- World bakes hold static scenery. `MeadowWorld` composites atmospheric maps and bakes settled lighting back into the background. Food and actors render above that layer. Prefer cached art and local changes over additional full-screen blends.
- Graphics quality caps the canvas DPR. Auto evaluates frame times during play. `core/debug/FrameMeter.ts` also tracks render timing and latency.
- Shared actor, item and effects helpers live under `render/actors/`, `render/items/`, `render/fx/` and `render/common/`. Keep timing and collision geometry in the logic service when an effect visualises either.

## Mazes and editor

Source grids live in [config/mazes/](config/mazes). `parseMaze` reads the rows. `validateMaze` checks gameplay invariants, including reachability through tunnels. The editor adds layout checks for the design conventions.

The editor source lives in [prototypes/pacman/maze-maker/](../../../prototypes/pacman/maze-maker). It imports the game's summer art and maze presets. Most edits rebake a patch of the cached board. The full redraw command rebuilds the scene. The editor supports horizontal and vertical tunnel pairs, undo and redo, and TypeScript import and export.

From the repo root, run `node prototypes/pacman/build.mjs maze-maker --minify` and open `prototypes/pacman/maze-maker.html`. Edit the TypeScript or template to change the editor and rebuild the standalone HTML.

## Tests and development tools

```sh
npm run check
npm test -- src/games/pacman
npm test
npx eslint src/games/pacman
```

Most `*.test.ts` files sit in the area they exercise. Start at `logic/actors/` for steering and tunnels, `logic/level/` for routing, `logic/doom/` and `logic/station/` for boss rules, and `render/` for drawing regressions. Use the affected directory as the Vitest filter when iterating. Keep scenario fixtures close to their consumers.

Balance simulations are in [logic/balance/](logic/balance). Use the dev panel for world and phase selection, and the frame meter to observe graphics cost during live play. See [the prototype guide](../../../prototypes/pacman/README.md) for standalone previews and build commands.
