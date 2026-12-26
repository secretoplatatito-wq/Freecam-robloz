# Freecam Bridge

Windows Roblox freecam companion (`FreecamBridge.exe`) built with **.NET 10 WPF**, loopback **WebSocket IPC**, and official **Roblox Studio** Luau tooling — paired with an interactive browser workbench for inspecting source files, validating protocol frames, and downloading a standalone repository ZIP.

## Repository Layout

- **`Freecam-Bridge/`** — Complete standalone Windows C#/.NET 10 WPF solution (`FreecamBridge.sln`), Roblox Studio Luau controller and plugin (`RobloxController/`), xUnit tests (`Tests/FreecamBridge.Tests/`), and manual QA checklist (`Tests/MANUAL_TEST_CHECKLIST.md`).
- **`.github/workflows/build.yml`** — GitHub Actions workflow that restores, builds, tests, publishes self-contained single-file `FreecamBridge.exe` (win-x64), computes `FreecamBridge.exe.sha256`, packages `RobloxController-Luau.zip`, uploads artifacts, and publishes a GitHub Release on `v*.*.*` tags or manual dispatch.
- **`.github/workflows/workbench-ci.yml`** — Linux CI check for the web workbench (typecheck, `node:test`, Vite production build).
- **`src/`, `server/`, `server.ts`** — Interactive source explorer, protocol validator, ZIP exporter, and companion preview web app.

## Cutting a GitHub Release

### Option A: Push a version tag
```bash
git tag v1.0.0
git push origin v1.0.0
```

### Option B: Run directly from GitHub Actions UI
1. Open the **Actions** tab on your GitHub repository.
2. Select **Build & Release Freecam Bridge**.
3. Click **Run workflow**.
4. Enter a version (e.g., `1.0.0`) and check **Create or update a GitHub Release with build assets**.

Both options upload:
- `FreecamBridge.exe` (Windows x64, self-contained single file)
- `FreecamBridge.exe.sha256`
- `RobloxController-Luau.zip`

## Important Platform Boundary

Freecam Bridge performs **no** DLL injection, executable patching, memory reads/writes, or anti-cheat bypasses. Official live Roblox Player experiences (`RobloxPlayerBeta.exe`) do not expose an external camera API, so the companion explicitly reports `UNSUPPORTED ENVIRONMENT` for the live player client. Camera control works in compatible **Roblox Studio** experiences via `FreecamController.client.lua` and the official `HttpService:CreateWebStreamClient` WebSocket API.

See [`Freecam-Bridge/README.md`](Freecam-Bridge/README.md) and [`Freecam-Bridge/RobloxController/README.md`](Freecam-Bridge/RobloxController/README.md) for full installation and troubleshooting instructions.

## License

MIT — see [`LICENSE`](LICENSE).
