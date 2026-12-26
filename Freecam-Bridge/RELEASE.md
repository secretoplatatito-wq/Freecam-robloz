## Freecam Bridge Release

Self-contained Windows x64 build compiled automatically via GitHub Actions on `windows-latest` using **.NET 10 SDK**.

### Assets Included
- **`FreecamBridge.exe`** — Single-file self-contained Windows 10/11 (x64) desktop companion (no separate .NET runtime required).
- **`FreecamBridge.exe.sha256`** — SHA-256 checksum for integrity verification.
- **`RobloxController-Luau.zip`** — `FreecamController.client.lua`, `FreecamBridgePlugin.server.lua`, and setup guide for Roblox Studio.

### Verify Checksum (PowerShell)
```powershell
$expected = (Get-Content .\FreecamBridge.exe.sha256).Split(' ')[0]
$actual = (Get-FileHash .\FreecamBridge.exe -Algorithm SHA256).Hash
"Match: $($expected -eq $actual)"
```

### Quick Start
1. Extract `RobloxController-Luau.zip` and follow `README.md` to install `FreecamController.client.lua` and `FreecamBridgePlugin.server.lua` in **Roblox Studio**.
2. Run `FreecamBridge.exe` on Windows 10/11.
3. Click **ConnectBridge** on the **Freecam Bridge** toolbar in Roblox Studio.

### Platform Boundary
Direct external camera control is **not** exposed by the official live Roblox Player (`RobloxPlayerBeta.exe`). This companion uses Roblox Studio's official `HttpService:CreateWebStreamClient` API only and performs no DLL injection, executable patching, or memory manipulation.
