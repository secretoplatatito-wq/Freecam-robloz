using System.IO;
using System.Text.Json;
using FreecamBridge.Services;

namespace FreecamBridge.Settings;

/// <summary>
/// Persists user settings to JSON and recovers gracefully from corrupted files
/// by backing up the invalid file and falling back to safe defaults.
/// </summary>
public sealed class SettingsStore
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true
    };

    private readonly string _settingsPath;
    private readonly AppLogger? _logger;

    public string SettingsPath => _settingsPath;

    public SettingsStore(string? settingsPath = null, AppLogger? logger = null)
    {
        _settingsPath = settingsPath ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "FreecamBridge",
            "settings.json");
        _logger = logger;
    }

    public (AppSettings Settings, bool RecoveredFromError) Load()
    {
        try
        {
            if (!File.Exists(_settingsPath))
            {
                return (new AppSettings(), false);
            }

            var json = File.ReadAllText(_settingsPath);
            if (string.IsNullOrWhiteSpace(json))
            {
                BackupCorruptFile();
                return (new AppSettings(), true);
            }

            var parsed = JsonSerializer.Deserialize<AppSettings>(json, SerializerOptions);
            if (parsed is null)
            {
                BackupCorruptFile();
                return (new AppSettings(), true);
            }

            var sanitized = parsed.Sanitize();
            return (sanitized, false);
        }
        catch (Exception ex)
        {
            _logger?.Warn($"Invalid settings file detected; restoring defaults ({ex.Message}).");
            BackupCorruptFile();
            return (new AppSettings(), true);
        }
    }

    public void Save(AppSettings settings)
    {
        var sanitized = settings.Sanitize();
        var directory = Path.GetDirectoryName(_settingsPath);
        if (!string.IsNullOrEmpty(directory))
        {
            Directory.CreateDirectory(directory);
        }

        var json = JsonSerializer.Serialize(sanitized, SerializerOptions);
        var tempPath = _settingsPath + ".tmp";
        File.WriteAllText(tempPath, json);
        File.Move(tempPath, _settingsPath, overwrite: true);
    }

    private void BackupCorruptFile()
    {
        try
        {
            if (File.Exists(_settingsPath))
            {
                var backupPath = $"{_settingsPath}.corrupt-{DateTime.UtcNow:yyyyMMddHHmmss}.bak";
                File.Move(_settingsPath, backupPath, overwrite: true);
            }
        }
        catch
        {
            // Best-effort backup; never crash on recovery.
        }
    }
}
