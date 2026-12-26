# Manual Test Checklist (Requires Windows 10/11 + Roblox Studio)

Automated xUnit tests in `Tests/FreecamBridge.Tests/` cover protocol validation, RFC 6455 accept-key generation, process state resolution, settings sanitization/corruption recovery, and controller-confirmation state transitions.

The following checks require a live Windows desktop session with Roblox Studio and must **not** be marked passed without executing them manually:

1. **Application Startup**: Launch `FreecamBridge.exe` on a clean Windows 10/11 machine without .NET installed. Confirm single-instance mutex prevents a second window.
2. **Process Detection**: Launch `RobloxStudioBeta.exe` and verify status transitions from `ROBLOX NOT DETECTED` → `ROBLOX DETECTED` with no duplicate notifications.
3. **Unsupported Live Client & Keyboard Relay**: Launch `RobloxPlayerBeta.exe` and verify status displays `UNSUPPORTED ENVIRONMENT`, `Freecam State` shows `Unconfirmed (Live Client)`, and the **Send Shift + P** / **Send P** Keyboard Relay buttons appear (with zero DLL injection or memory access).
4. **Process Exit & Restart**: Close Roblox Studio, verify `ROBLOX CLOSED`, relaunch Studio, and verify fresh PID detection.
5. **Studio Plugin Handshake**: Click `ConnectBridge` in Roblox Studio and confirm `CAMERA CONTROLLER CONNECTED` plus the active place name in `FreecamBridge.exe`.
6. **Global Shortcut & Toggle**: Press `Ctrl + Shift + P` (or configured hotkey) while connected; confirm the camera only reports `Enabled` after `controller_ack`.
7. **Freecam Movement & Restoration**: Test `W/A/S/D`, `Space`, `Left Ctrl`, `Left Shift`, right-mouse look, and `Escape`. Verify original `CameraType`, `CFrame`, `FieldOfView`, and mouse behavior restore identically.
8. **Character Respawn**: Reset character while freecam is active; exit freecam and confirm camera attaches cleanly to the new `Humanoid` without killing or teleporting the character.
9. **Settings Persistence & Corrupt Recovery**: Save custom hotkey/theme, relaunch app, confirm settings persist. Corrupt `%AppData%\FreecamBridge\settings.json`, relaunch, and verify `.corrupt-*.bak` backup and safe defaults.
10. **Clean Shutdown**: Close `FreecamBridge.exe`; confirm plugin disconnects cleanly and `ws://127.0.0.1:28475` stops listening.
