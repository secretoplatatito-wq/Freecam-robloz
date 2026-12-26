using System.IO;
using FreecamBridge.Settings;
using Xunit;

namespace FreecamBridge.Tests;

public sealed class SettingsStoreTests
{
    [Fact]
    public void Sanitize_ClampsInvalidSpeedPortSensitivityAndHotkey()
    {
        var bad = new AppSettings
        {
            ToggleHotkey = "INVALID",
            MovementSpeed = 9999,
            LookSensitivity = -5,
            WebSocketPort = 22
        };

        var clean = bad.Sanitize();

        Assert.Equal(AppSettings.DefaultHotkey, clean.ToggleHotkey);
        Assert.Equal(200.0, clean.MovementSpeed);
        Assert.Equal(0.05, clean.LookSensitivity);
        Assert.Equal(AppSettings.DefaultPort, clean.WebSocketPort);
    }

    [Fact]
    public void Load_RecoversGracefullyFromCorruptJson()
    {
        var dir = Path.Combine(Path.GetTempPath(), $"freecam-bridge-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(dir);
        var file = Path.Combine(dir, "settings.json");

        try
        {
            File.WriteAllText(file, "{ corrupted json !!");
            var store = new SettingsStore(file);

            var (loaded, recovered) = store.Load();

            Assert.True(recovered);
            Assert.Equal(AppSettings.DefaultHotkey, loaded.ToggleHotkey);
            Assert.NotEmpty(Directory.GetFiles(dir, "settings.json.corrupt-*.bak"));
        }
        finally
        {
            Directory.Delete(dir, recursive: true);
        }
    }
}
