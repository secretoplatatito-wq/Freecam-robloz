using Microsoft.Win32;

namespace FreecamBridge.Services;

/// <summary>
/// Manages optional launch-with-Windows registration under HKCU (no admin required).
/// </summary>
public static class StartupService
{
    private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string AppValueName = "FreecamBridge";

    public static bool SetLaunchWithWindows(bool enabled, AppLogger logger)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKeyPath, writable: true);
            if (key is null)
            {
                logger.Warn("Unable to open HKCU Run registry key.");
                return false;
            }

            if (enabled)
            {
                var exePath = Environment.ProcessPath;
                if (string.IsNullOrWhiteSpace(exePath))
                {
                    logger.Warn("Could not resolve executable path for startup registration.");
                    return false;
                }

                key.SetValue(AppValueName, $"\"{exePath}\" --minimized", RegistryValueKind.String);
                logger.Info("Enabled launch with Windows via HKCU Run key.");
            }
            else
            {
                key.DeleteValue(AppValueName, throwOnMissingValue: false);
                logger.Info("Disabled launch with Windows.");
            }

            return true;
        }
        catch (Exception ex)
        {
            logger.Error("Failed to update launch-with-Windows setting.", ex);
            return false;
        }
    }

    public static bool IsEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKeyPath, writable: false);
            return key?.GetValue(AppValueName) is string value && !string.IsNullOrWhiteSpace(value);
        }
        catch
        {
            return false;
        }
    }
}
