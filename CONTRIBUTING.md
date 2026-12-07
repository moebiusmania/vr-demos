# Contributing

Thanks for helping out. This is a small project, so the process is light.

## Setup

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev      # HTTPS dev server on the LAN; open the printed URL on your phone
```

HTTPS is required because iOS only grants DeviceOrientation (gyro) over a secure context.

## Before opening a PR

```sh
bun test
bun run build    # typecheck + production build; the typecheck is the only lint
```

CI runs both on `main`, so both must pass.

## Guidelines

- Keep A-Frame components in `demos/<name>/` thin. Put testable logic with no A-Frame dependency in `src/` and cover it in `tests/`.
- Platform APIs (Fullscreen, orientation lock, permissions) are missing in some browsers. Feature-detect them and swallow failures instead of throwing.
- Don't upgrade `three` independently of A-Frame. It is aliased to the `super-three` build A-Frame expects.
- A new demo needs three edits: its folder under `demos/`, an entry in `build.rollupOptions.input` in `vite.config.ts`, and a link in the root `index.html`.
- Test on a real iPhone in a Cardboard viewer when your change affects rendering or input.

## Pull requests

- Branch from `main` and keep each PR focused on one change.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (`feat:`, `fix:`, `chore:`, with an optional scope such as `feat(maze):`).
- PRs are merged with **rebase and merge** only, so the commits in your PR land on `main` as they are. Keep them clean and meaningful, and squash fixups before requesting review.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
