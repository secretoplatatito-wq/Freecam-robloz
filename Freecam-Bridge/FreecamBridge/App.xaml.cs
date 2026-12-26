using System.Windows;
using System.Windows.Media;
using System.Windows.Threading;
using FreecamBridge.Services;
using FreecamBridge.Settings;

namespace FreecamBridge;

public partial class App : Application
{
    private const string MutexName = "Local\\FreecamBridge.SingleInstance";
    private Mutex? _singleInstanceMutex;
    private AppLogger? _logger;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        _logger = new AppLogger();

        _singleInstanceMutex = new Mutex(initiallyOwned: true, MutexName, out var isNewInstance);
        if (!isNewInstance)
        {
            MessageBox.Show(
                "Freecam Bridge is already running.",
                "Freecam Bridge",
                MessageBoxButton.OK,
                MessageBoxImage.Information);
            Shutdown(0);
            return;
        }

        DispatcherUnhandledException += OnDispatcherUnhandledException;
        AppDomain.CurrentDomain.UnhandledException += OnDomainUnhandledException;

        var settingsStore = new SettingsStore(logger: _logger);
        var (settings, recovered) = settingsStore.Load();

        ApplyTheme(settings.Theme);

        var startMinimized = settings.StartMinimized ||
                             e.Args.Any(a => string.Equals(a, "--minimized", StringComparison.OrdinalIgnoreCase));

        var window = new MainWindow(_logger, settingsStore, settings, recovered);
        MainWindow = window;

        if (startMinimized)
        {
            window.WindowState = WindowState.Minimized;
        }

        window.Show();
    }

    public static void ApplyTheme(AppTheme theme)
    {
        var resources = Current.Resources;
        switch (theme)
        {
            case AppTheme.SlateLight:
                SetBrush(resources, "CanvasBrush", "#F6F6F9");
                SetBrush(resources, "SurfaceBrush", "#FFFFFF");
                SetBrush(resources, "SurfaceHoverBrush", "#EFEFF5");
                SetBrush(resources, "BorderSubtleBrush", "#DCDCE6");
                SetBrush(resources, "TextPrimaryBrush", "#14141C");
                SetBrush(resources, "TextSecondaryBrush", "#5B5B6E");
                SetBrush(resources, "AccentBrush", "#7C3AED");
                SetBrush(resources, "AccentHoverBrush", "#6D28D9");
                break;

            case AppTheme.ObsidianHighContrast:
                SetBrush(resources, "CanvasBrush", "#050507");
                SetBrush(resources, "SurfaceBrush", "#0E0E13");
                SetBrush(resources, "SurfaceHoverBrush", "#181822");
                SetBrush(resources, "BorderSubtleBrush", "#3A3A4D");
                SetBrush(resources, "TextPrimaryBrush", "#FFFFFF");
                SetBrush(resources, "TextSecondaryBrush", "#C2C2D2");
                SetBrush(resources, "AccentBrush", "#A78BFA");
                SetBrush(resources, "AccentHoverBrush", "#C4B5FD");
                break;

            default:
                SetBrush(resources, "CanvasBrush", "#0C0C10");
                SetBrush(resources, "SurfaceBrush", "#14141B");
                SetBrush(resources, "SurfaceHoverBrush", "#1B1B24");
                SetBrush(resources, "BorderSubtleBrush", "#24242F");
                SetBrush(resources, "TextPrimaryBrush", "#F2F2F6");
                SetBrush(resources, "TextSecondaryBrush", "#9898A8");
                SetBrush(resources, "AccentBrush", "#8B5CF6");
                SetBrush(resources, "AccentHoverBrush", "#A78BFA");
                break;
        }
    }

    private static void SetBrush(ResourceDictionary resources, string key, string hex)
    {
        var color = (Color)ColorConverter.ConvertFromString(hex);
        resources[key] = new SolidColorBrush(color);
    }

    private void OnDispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        _logger?.Error("Unhandled UI exception.", e.Exception);
        MessageBox.Show(
            $"An unexpected error occurred and was logged:\n{e.Exception.Message}",
            "Freecam Bridge",
            MessageBoxButton.OK,
            MessageBoxImage.Error);
        e.Handled = true;
    }

    private void OnDomainUnhandledException(object sender, UnhandledExceptionEventArgs e)
    {
        if (e.ExceptionObject is Exception ex)
        {
            _logger?.Error("Fatal unhandled exception.", ex);
        }
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _logger?.Info("Application exiting cleanly.");
        _logger?.Dispose();
        _singleInstanceMutex?.Dispose();
        base.OnExit(e);
    }
}
