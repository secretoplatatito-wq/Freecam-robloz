# Roblox Controller & Studio Plugin

This directory contains the two supported Roblox Luau modules:

1. `FreecamController.client.lua` — LocalScript for `StarterPlayer → StarterPlayerScripts`.
2. `FreecamBridgePlugin.server.lua` — Roblox Studio Plugin connecting to `FreecamBridge.exe` via `HttpService:CreateWebStreamClient(Enum.WebStreamClientType.WebSocket, ...)`.

## Installing the Controller in Roblox Studio

1. Open your experience in **Roblox Studio**.
2. In **Explorer**, expand `StarterPlayer` → `StarterPlayerScripts`.
3. Create a new `LocalScript` named `FreecamController` and paste `FreecamController.client.lua`.
4. Press **Play** to test standalone controls:
   - `P` — Toggle freecam (configurable)
   - `W / A / S / D` — Horizontal movement
   - `Space / Left Ctrl` — Ascend / descend
   - `Left Shift` — Speed boost
   - `Right Mouse Button` (hold) — Look rotation
   - `Escape` — Exit freecam and restore original camera

## Installing the Studio Plugin Bridge

1. In Roblox Studio, select **Plugins → Plugins Folder**.
2. Copy `FreecamBridgePlugin.server.lua` into your local Plugins folder (or right-click → **Save as Local Plugin** inside Studio).
3. Launch `FreecamBridge.exe` on Windows.
4. Click **ConnectBridge** on the **Freecam Bridge** toolbar in Roblox Studio.
5. Studio opens `ws://127.0.0.1:28475/freecam`, completes the `controller_hello` handshake, and relays toggle/config commands over `ReplicatedStorage.FreecamBridgeEvents`.

## Known Platform Limitation

`HttpService:CreateWebStreamClient` is a **Roblox Studio-only** API. It cannot run inside published live experiences or arbitrary third-party Roblox games launched via `RobloxPlayerBeta.exe`. `FreecamBridge.exe` detects `RobloxPlayerBeta.exe` and explicitly displays `UNSUPPORTED ENVIRONMENT` instead of faking camera control.
