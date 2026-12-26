using System.Diagnostics;
using System.Runtime.InteropServices;

namespace FreecamBridge.Freecam;

public sealed record InputRelayResult(bool Success, string Message);

/// <summary>
/// Sends standard OS keyboard input (SendInput with hardware scan codes) to the
/// official RobloxPlayerBeta window. Performs NO DLL injection, NO memory access,
/// NO executable patching, and NO security/permission bypass.
///
/// Works only when:
///   1. The live experience permits Roblox's built-in Shift + P freecam (creator/admin/owner), OR
///   2. The published experience includes FreecamController.client.lua listening for P.
/// </summary>
public static class RobloxInputRelay
{
    private const uint InputKeyboard = 1;
    private const uint KeyEventFKeyUp = 0x0002;
    private const uint KeyEventFScanCode = 0x0008;
    private const uint MapVkToVsc = 0;

    private const ushort VkLShift = 0xA0;
    private const ushort VkControl = 0x11;
    private const ushort VkMenu = 0x12;
    private const ushort VkShift = 0x10;
    private const ushort VkP = 0x50;
    private const int SwRestore = 9;

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public InputUnion U;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputUnion
    {
        [FieldOffset(0)]
        public MOUSEINPUT mi;
        [FieldOffset(0)]
        public KEYBDINPUT ki;
        [FieldOffset(0)]
        public HARDWAREINPUT hi;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public nint dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public nint dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct HARDWAREINPUT
    {
        public uint uMsg;
        public ushort wParamL;
        public ushort wParamH;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [DllImport("user32.dll")]
    private static extern uint MapVirtualKeyW(uint uCode, uint uMapType);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(nint hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(nint hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(nint hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern nint GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    public static async Task<InputRelayResult> SendBuiltInFreecamShortcutAsync(int processId)
    {
        return await SendChordToProcessAsync(
            processId,
            includeShift: true,
            keyVk: VkP,
            label: "Shift + P (built-in Roblox freecam for permitted experiences)").ConfigureAwait(false);
    }

    public static async Task<InputRelayResult> SendControllerToggleKeyAsync(int processId)
    {
        return await SendChordToProcessAsync(
            processId,
            includeShift: false,
            keyVk: VkP,
            label: "P (for published experiences containing FreecamController.client.lua)").ConfigureAwait(false);
    }

    private static async Task<InputRelayResult> SendChordToProcessAsync(
        int processId,
        bool includeShift,
        ushort keyVk,
        string label)
    {
        if (processId <= 0)
        {
            return new InputRelayResult(false, "No running RobloxPlayerBeta process was found.");
        }

        Process? process = null;
        try
        {
            process = Process.GetProcessById(processId);
            if (process.HasExited)
            {
                return new InputRelayResult(false, "RobloxPlayerBeta has already exited.");
            }

            var hwnd = process.MainWindowHandle;
            if (hwnd == 0)
            {
                return new InputRelayResult(false, "RobloxPlayerBeta window handle is unavailable yet. Wait for the game window to load.");
            }

            if (IsIconic(hwnd))
            {
                ShowWindow(hwnd, SwRestore);
                await Task.Delay(80).ConfigureAwait(false);
            }

            if (GetForegroundWindow() != hwnd)
            {
                if (!SetForegroundWindow(hwnd))
                {
                    return new InputRelayResult(false, "Windows prevented focusing RobloxPlayerBeta. Click inside the Roblox window and try again.");
                }

                await Task.Delay(75).ConfigureAwait(false);
            }

            // Wait briefly for physical Ctrl/Alt/Shift keys to release when invoked via global hotkey (e.g. Ctrl+Shift+P)
            var deadline = Environment.TickCount64 + 300;
            while (Environment.TickCount64 < deadline &&
                   (IsKeyDown(VkControl) || IsKeyDown(VkMenu) || IsKeyDown(VkShift)))
            {
                await Task.Delay(15).ConfigureAwait(false);
            }

            var inputs = new List<INPUT>();
            if (includeShift)
            {
                inputs.Add(CreateKeyInput(VkLShift, keyUp: false));
            }
            inputs.Add(CreateKeyInput(keyVk, keyUp: false));

            var downSent = SendInput((uint)inputs.Count, inputs.ToArray(), Marshal.SizeOf<INPUT>());
            await Task.Delay(45).ConfigureAwait(false);

            var upInputs = new List<INPUT>
            {
                CreateKeyInput(keyVk, keyUp: true)
            };
            if (includeShift)
            {
                upInputs.Add(CreateKeyInput(VkLShift, keyUp: true));
            }

            var upSent = SendInput((uint)upInputs.Count, upInputs.ToArray(), Marshal.SizeOf<INPUT>());
            if (downSent == 0 || upSent == 0)
            {
                var err = Marshal.GetLastWin32Error();
                return new InputRelayResult(false, $"Windows SendInput did not deliver the keystroke (error {err}).");
            }

            return new InputRelayResult(
                true,
                $"Sent {label} to RobloxPlayerBeta (PID {processId}). Check the game window — live client does not report confirmation back.");
        }
        catch (Exception ex)
        {
            return new InputRelayResult(false, $"Failed relaying keystroke to RobloxPlayerBeta: {ex.Message}");
        }
        finally
        {
            process?.Dispose();
        }
    }

    private static bool IsKeyDown(int virtualKey)
    {
        return (GetAsyncKeyState(virtualKey) & 0x8000) != 0;
    }

    private static INPUT CreateKeyInput(ushort virtualKey, bool keyUp)
    {
        var scanCode = (ushort)MapVirtualKeyW(virtualKey, MapVkToVsc);
        var flags = KeyEventFScanCode | (keyUp ? KeyEventFKeyUp : 0u);
        return new INPUT
        {
            type = InputKeyboard,
            U = new InputUnion
            {
                ki = new KEYBDINPUT
                {
                    wVk = virtualKey,
                    wScan = scanCode,
                    dwFlags = flags,
                    time = 0,
                    dwExtraInfo = 0
                }
            }
        };
    }
}
