# Contributing

Thanks for helping out. This is a small project, so the process is light.

## Setup

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev      # HTTPS dev server on the LAN; open the printed URL on your phone
```

HTTPS is required because iOS only grants motion access over a secure context.

## Before opening a PR

```sh
bun test
bun run build    # typecheck + production build; the typecheck is the only lint
```

CI runs both on `main`, so both must pass.

## Guidelines

- Keep the stages in `src/stages/` about what is on screen. Put testable logic with no A-Frame or three.js scene in `src/input/`, `src/maze/` or `src/platform/` and cover it in `tests/`.
- Platform APIs (Fullscreen, orientation lock, permissions) are missing in some browsers. Feature-detect them and swallow failures instead of throwing.
- Don't upgrade `three` independently of A-Frame. It is aliased to the `super-three` build A-Frame expects.
- Everything after the start screen must work with a gamepad alone and with touch alone: the phone is inside a viewer by then.
- Models and renders are built by the scripts in `art/`. Change the script and rebuild; don't edit the files in `public/world/` by hand.
- Follow [`docs/style-guide.md`](docs/style-guide.md) for anything visible, and [`docs/adding-an-experience.md`](docs/adding-an-experience.md) to add a demo.
- Test on a real iPhone in a Cardboard viewer when your change affects rendering or input.

## Pull requests

- Branch from `main` and keep each PR focused on one change.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (`feat:`, `fix:`, `chore:`, with an optional scope such as `feat(maze):`).
- PRs are merged with **rebase and merge** only, so the commits in your PR land on `main` as they are. Keep them clean and meaningful, and squash fixups before requesting review.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
