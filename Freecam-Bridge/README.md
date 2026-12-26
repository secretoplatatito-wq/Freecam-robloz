# Freecam Bridge

**Freecam Bridge** is a lightweight Windows companion application (`FreecamBridge.exe`) and Roblox Studio Luau camera controller built with **.NET 10 WPF**, loopback **WebSocket IPC**, and official **Roblox Studio** APIs.

> **Important Architectural Boundary**: Freecam Bridge does **not** perform DLL injection, executable patching, memory reads/writes, or anti-cheat bypasses. Direct external camera control is **not** exposed by the official live Roblox Player (`RobloxPlayerBeta.exe`). The companion's freecam controller operates strictly inside compatible **Roblox Studio** experiences using the official `HttpService:CreateWebStreamClient` WebSocket API and the included `FreecamController.client.lua` script.

---

## Features

- **Low-CPU Roblox Process Monitor**: Tracks `RobloxStudioBeta` and `RobloxPlayerBeta` startup, termination, crashes, and restarts without duplicate notifications.
- **Explicit 6-State Status Machine**:
  - `ROBLOX NOT DETECTED`
  - `ROBLOX DETECTED`
  - `CAMERA CONTROLLER CONNECTED`
  - `CAMERA CONTROLLER DISCONNECTED`
  - `ROBLOX CLOSED`
  - `UNSUPPORTED ENVIRONMENT`
- **Confirmation-Enforced Freecam Control**: Never reports freecam as enabled unless the Roblox Studio controller sends a positive `controller_ack`.
- **Standalone Luau Freecam Controller**: Smooth movement (`W/A/S/D`, `Space`, `Left Ctrl`, `Left Shift`), right-mouse look, configurable bindings, single-instance guard, respawn and `CurrentCamera` replacement handling, and full camera restoration.
- **Loopback WebSocket Server**: RFC 6455 `TcpListener` on `ws://127.0.0.1:28475/freecam` requiring no Administrator privileges or `http.sys` URL ACL setup. Includes `GET /health`.
- **Global Hotkey Manager**: Win32 `RegisterHotKey` integration with optional `Ctrl`/`Shift`/`Alt` modifiers.
- **Settings & Recovery**: Persisted to `%AppData%\FreecamBridge\settings.json` with atomic writes and automatic backup/recovery for corrupted files.
- **Rotating File Logger**: Diagnostics saved under `%AppData%\FreecamBridge\logs\`.
- **Automated GitHub Actions Release Pipeline**: Builds, tests, publishes self-contained single-file `FreecamBridge.exe` (win-x64), computes SHA-256 checksums, uploads artifacts, and creates GitHub Releases on `v*.*.*` tags.

---

## Repository Structure

```text
Freecam-Bridge/
├── FreecamBridge/
│   ├── App.xaml / App.xaml.cs
│   ├── MainWindow.xaml / MainWindow.xaml.cs
│   ├── FreecamBridge.csproj
│   ├── Detection/
│   │   ├── RobloxStatus.cs
│   │   └── RobloxProcessMonitor.cs
│   ├── Communication/
│   │   ├── BridgeProtocol.cs
│   │   └── WebSocketBridgeServer.cs
│   ├── Freecam/
│   │   ├── FreecamCoordinator.cs
│   │   └── GlobalHotkeyManager.cs
│   ├── Settings/
│   │   ├── AppSettings.cs
│   │   └── SettingsStore.cs
│   ├── Services/
│   │   ├── AppLogger.cs
│   │   ├── NotificationService.cs
│   │   └── StartupService.cs
│   └── Resources/
│       └── Theme.xaml
├── RobloxController/
│   ├── FreecamController.client.lua
│   ├── FreecamBridgePlugin.server.lua
│   └── README.md
├── Tests/
│   ├── FreecamBridge.Tests/
│   └── MANUAL_TEST_CHECKLIST.md
├── .github/workflows/build.yml
├── LICENSE
├── README.md
└── FreecamBridge.sln
```

---

## Requirements

- **Running `FreecamBridge.exe`**: Windows 10 or Windows 11 (x64). No separate .NET runtime install required for the self-contained Release build.
- **Building Locally**: [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) on Windows.
- **Using Freecam**: Roblox Studio with `FreecamController.client.lua` (and optionally `FreecamBridgePlugin.server.lua`).

---

## Building via GitHub Actions

1. Push this repository to GitHub.
2. GitHub Actions automatically runs `.github/workflows/build.yml` on `windows-latest`:
   - Restores and builds `FreecamBridge.sln` in `Release`.
   - Runs xUnit automated tests in `Tests/FreecamBridge.Tests/`.
   - Publishes self-contained single-file `FreecamBridge.exe` (`win-x64`) + `FreecamBridge.exe.sha256`.
   - Uploads `FreecamBridge-win-x64` as a downloadable workflow artifact.
3. To create a versioned GitHub Release with downloadable assets:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

---

## Installing in Roblox Studio

See [`RobloxController/README.md`](RobloxController/README.md) for full setup steps.

1. Place `FreecamController.client.lua` inside `StarterPlayer → StarterPlayerScripts`.
2. Save `FreecamBridgePlugin.server.lua` as a local plugin in Studio's Plugins folder.
3. Start `FreecamBridge.exe`, open Studio, and click **ConnectBridge** on the **Freecam Bridge** toolbar.

> **Note on Play Solo VM Separation**: In Roblox Studio Play Solo, a local plugin executes in a separate VM from the client `LocalScript`. `FreecamController.client.lua` always works standalone via keyboard (`P`, `WASD`, `Space`, `Left Ctrl`, `Shift`, `Esc`). For cross-VM Play Solo relaying from the plugin, route `Command`/`Status` messages through a `RemoteEvent` with a small server relay script in your Studio experience, or use Studio's built-in edit-mode camera APIs.

---

## Known Limitations

- **Live Roblox Player (`RobloxPlayerBeta.exe`)**: Third-party published games and the official live player client do not expose a local WebSocket camera API. Process detection works, and **Keyboard Relay Mode** lets you send standard OS keyboard input (`Send Shift + P` for Roblox's built-in freecam in permitted experiences, or `Send P` for your own published experience containing `FreecamController.client.lua`) via Win32 `SendInput` with zero DLL injection or memory access. Because the live client sends no confirmation back, status remains explicitly marked unconfirmed / `UNSUPPORTED ENVIRONMENT` for WebSocket IPC.
- **Single-Instance Companion**: Only one `FreecamBridge.exe` process runs per user session.
- **Hotkey Collisions**: Default global shortcut is `Ctrl + Shift + P` so plain `P` typing across Windows is never blocked. If another app owns it, change it in **Settings**.

---

## Local Build Commands (Windows)

```powershell
dotnet restore FreecamBridge.sln
dotnet test Tests/FreecamBridge.Tests/FreecamBridge.Tests.csproj -c Release
dotnet publish FreecamBridge/FreecamBridge.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o ./publish-output
```

---

## Troubleshooting

- **Port 28475 already in use**: Close any duplicate listener or update `WebSocketPort` in `%AppData%\FreecamBridge\settings.json`.
- **Corrupted settings**: Delete or inspect `%AppData%\FreecamBridge\settings.json` — the app automatically backs up invalid files as `.corrupt-*.bak` and restores defaults.
- **Diagnostics**: Inspect daily logs in `%AppData%\FreecamBridge\logs\`.

## License

MIT — see [`LICENSE`](LICENSE).
