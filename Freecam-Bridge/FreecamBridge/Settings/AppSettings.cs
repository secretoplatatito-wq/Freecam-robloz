using System.Text.Json.Serialization;

namespace FreecamBridge.Settings;

public enum AppTheme
{
    CharcoalDark,
    ObsidianHighContrast,
    SlateLight
}

public sealed record AppSettings
{
    public const int DefaultPort = 28475;
    public const string DefaultHotkey = "P";

    public bool StartMinimized { get; init; }
    public bool LaunchWithWindows { get; init; }
    public bool NotificationsEnabled { get; init; } = true;
    public string ToggleHotkey { get; init; } = DefaultHotkey;
    public double MovementSpeed { get; init; } = 32.0;
    public double LookSensitivity { get; init; } = 0.25;
    public int WebSocketPort { get; init; } = DefaultPort;
    public bool RequireCtrlModifier { get; init; } = true;
    public bool RequireShiftModifier { get; init; } = true;
    public bool RequireAltModifier { get; init; }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public AppTheme Theme { get; init; } = AppTheme.CharcoalDark;

    public string RepositoryUrl { get; init; } = "https://github.com/your-org/Freecam-Bridge";

    public AppSettings Sanitize()
    {
        var hotkey = string.IsNullOrWhiteSpace(ToggleHotkey)
            ? DefaultHotkey
            : ToggleHotkey.Trim().ToUpperInvariant();

        if (!AllowedHotkeys.Contains(hotkey))
        {
            hotkey = DefaultHotkey;
        }

        var speed = double.IsFinite(MovementSpeed) ? Math.Clamp(MovementSpeed, 4.0, 200.0) : 32.0;
        var sensitivity = double.IsFinite(LookSensitivity) ? Math.Clamp(LookSensitivity, 0.05, 1.5) : 0.25;
        var port = WebSocketPort is >= 1024 and <= 65535 ? WebSocketPort : DefaultPort;
        var theme = Enum.IsDefined(Theme) ? Theme : AppTheme.CharcoalDark;

        return this with
        {
            ToggleHotkey = hotkey,
            MovementSpeed = Math.Round(speed, 1),
            LookSensitivity = Math.Round(sensitivity, 2),
            WebSocketPort = port,
            Theme = theme,
            RepositoryUrl = string.IsNullOrWhiteSpace(RepositoryUrl)
                ? "https://github.com/your-org/Freecam-Bridge"
                : RepositoryUrl.Trim()
        };
    }

    public static readonly HashSet<string> AllowedHotkeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "P", "O", "K", "L", "F6", "F7", "F8", "F9", "F10", "Insert", "Home", "End"
    };
}
