using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using FreecamBridge.Services;
using FreecamBridge.Settings;

namespace FreecamBridge.Freecam;

/// <summary>
/// Registers a single system-wide hotkey via Win32 RegisterHotKey.
/// Avoids low-level keyboard hooks to keep CPU usage near zero and stay safe.
/// </summary>
public sealed class GlobalHotkeyManager : IDisposable
{
    private const int WmHotkey = 0x0312;
    private const int HotkeyId = 0x4643; // "FC"
    private const uint ModAlt = 0x0001;
    private const uint ModControl = 0x0002;
    private const uint ModShift = 0x0004;
    private const uint ModNoRepeat = 0x4000;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool RegisterHotKey(nint hWnd, int id, uint fsModifiers, uint vk);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UnregisterHotKey(nint hWnd, int id);

    private readonly AppLogger _logger;
    private HwndSource? _source;
    private nint _windowHandle;
    private bool _registered;

    public event EventHandler? HotkeyPressed;

    public GlobalHotkeyManager(AppLogger logger)
    {
        _logger = logger;
    }

    public bool Register(Window window, AppSettings settings)
    {
        Unregister();

        var helper = new WindowInteropHelper(window);
        _windowHandle = helper.EnsureHandle();
        _source = HwndSource.FromHwnd(_windowHandle);
        _source?.AddHook(WndProc);

        if (!Enum.TryParse<Key>(settings.ToggleHotkey, ignoreCase: true, out var key))
        {
            _logger.Warn($"Invalid hotkey '{settings.ToggleHotkey}'; falling back to P.");
            key = Key.P;
        }

        uint virtualKey = (uint)KeyInterop.VirtualKeyFromKey(key);
        uint modifiers = ModNoRepeat;
        if (settings.RequireAltModifier) modifiers |= ModAlt;
        if (settings.RequireCtrlModifier) modifiers |= ModControl;
        if (settings.RequireShiftModifier) modifiers |= ModShift;

        _registered = RegisterHotKey(_windowHandle, HotkeyId, modifiers, virtualKey);
        if (!_registered)
        {
            var err = Marshal.GetLastWin32Error();
            _logger.Warn($"Could not register global hotkey '{FormatHotkey(settings)}' (Win32 error {err}). Another app may own it.");
        }
        else
        {
            var hasModifier = settings.RequireAltModifier || settings.RequireCtrlModifier || settings.RequireShiftModifier;
            if (!hasModifier && IsPlainLetterKey(settings.ToggleHotkey))
            {
                _logger.Warn($"Registered bare global hotkey '{FormatHotkey(settings)}'. This captures '{settings.ToggleHotkey}' across Windows while running — add Ctrl/Shift/Alt in Settings to avoid blocking typing.");
            }
            else
            {
                _logger.Info($"Registered global hotkey '{FormatHotkey(settings)}'.");
            }
        }

        return _registered;
    }

    private static bool IsPlainLetterKey(string hotkey) =>
        hotkey.Length == 1 && char.IsLetter(hotkey[0]);

    public void Unregister()
    {
        if (_registered && _windowHandle != 0)
        {
            UnregisterHotKey(_windowHandle, HotkeyId);
            _registered = false;
        }

        if (_source is not null)
        {
            _source.RemoveHook(WndProc);
            _source = null;
        }
    }

    private nint WndProc(nint hwnd, int msg, nint wParam, nint lParam, ref bool handled)
    {
        if (msg == WmHotkey && wParam.ToInt32() == HotkeyId)
        {
            handled = true;
            HotkeyPressed?.Invoke(this, EventArgs.Empty);
        }

        return 0;
    }

    public static string FormatHotkey(AppSettings settings)
    {
        var parts = new List<string>();
        if (settings.RequireCtrlModifier) parts.Add("Ctrl");
        if (settings.RequireShiftModifier) parts.Add("Shift");
        if (settings.RequireAltModifier) parts.Add("Alt");
        parts.Add(settings.ToggleHotkey);
        return string.Join(" + ", parts);
    }

    public void Dispose()
    {
        Unregister();
    }
}
