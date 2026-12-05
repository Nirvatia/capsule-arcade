<p align="center">
  <img src="static/favicon.svg" width="72" height="72" alt="Capsule Arcade logo">
</p>

# Capsule Arcade

A browser arcade with Pac-Man, Snake, Tetris and Simon 1C. Pick a game from the capsule machine. The site supports English, Russian and Spanish.

![The capsule machine on the home page](docs/hub.png)

## Run locally

```sh
npm install
npm run dev
```

Use `npm run build` for a production build and `npm run preview` to serve that build locally.

## Pac-Man

Play as Blitz or Kira through four seasonal mazes. Every fifth stage is a boss level chosen from Hell and station B-7. Level 7 also hides a three-round arcade challenge. The game draws its visuals in Canvas2D and uses WebGL2 for screen effects.

- [Design](src/games/pacman/DESIGN.md) covers the current rules and art direction.
- [Architecture](src/games/pacman/ARCHITECTURE.md) shows where to find gameplay, rendering and tests.
- [Roadmap](src/games/pacman/ROADMAP.md) tracks open work.
- [Prototypes and maze editor](prototypes/pacman/README.md) documents the standalone tools and art previews.

Build the maze editor with `node prototypes/pacman/build.mjs maze-maker --minify`, then open `prototypes/pacman/maze-maker.html`. It can open and export the game's TypeScript maze files.

## Checks

```sh
npm run check
npm test
npm test -- src/games/pacman
npm run lint
```

The app uses SvelteKit, Svelte 5, TypeScript and Tailwind CSS. Routes live in `src/routes/`, games in `src/games/` and shared UI and translations in `src/shared/`. Pac-Man has its own in-game strings in `src/games/pacman/ui/i18n.ts`.

## По-русски

Capsule Arcade — браузерный сборник игр. Запуск: `npm install`, затем `npm run dev`. Правила Pac-Man, устройство кода и открытые задачи описаны в документах выше.

## En español

Capsule Arcade es una colección de juegos para el navegador. Para iniciarla, ejecuta `npm install` y luego `npm run dev`. Los documentos enlazados arriba describen las reglas, el código y las tareas pendientes de Pac-Man.

## License

[MIT](LICENSE)
