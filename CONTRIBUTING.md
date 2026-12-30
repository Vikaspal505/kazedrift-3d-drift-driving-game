# Contributing to KazeDrift

Thanks for checking out **KazeDrift**! Contributions that improve gameplay, performance, mobile compatibility, or documentation are welcome.

## Local Development

```bash
python tools/serve.py
```

Open `http://localhost:8000` in Chrome, Edge, Firefox, or Safari with WebGL 2 enabled.

## Running Checks

```bash
node tests/verify.mjs
```

## Pull Request Guidelines

- Keep changes focused and modular.
- Preserve both desktop (`WASD` + Arrow keys) and mobile touch controls.
- Verify no console errors and run `node tests/verify.mjs` before opening a PR.
