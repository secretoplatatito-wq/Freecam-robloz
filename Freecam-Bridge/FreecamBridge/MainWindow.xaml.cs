using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using FreecamBridge.Communication;
using FreecamBridge.Detection;
using FreecamBridge.Freecam;
using FreecamBridge.Services;
using FreecamBridge.Settings;

namespace FreecamBridge;

public partial class MainWindow : Window
{
    private readonly AppLogger _logger;
    private readonly SettingsStore _settingsStore;
    private readonly NotificationService _notifications;
    private readonly RobloxProcessMonitor _processMonitor;
    private readonly WebSocketBridgeServer _bridgeServer;
    private readonly FreecamCoordinator _coordinator;
    private readonly GlobalHotkeyManager _hotkeyManager;

    private AppSettings _settings;
    private bool _settingsViewOpen;
    private bool _isInitializing;

    public MainWindow(
        AppLogger logger,
        SettingsStore settingsStore,
        AppSettings initialSettings,
        bool recoveredInvalidSettings)
    {
        _isInitializing = true;
        InitializeComponent();

        _logger = logger;
        _settingsStore = settingsStore;
        _settings = initialSettings.Sanitize();

        _notifications = new NotificationService { Enabled = _settings.NotificationsEnabled };
        _processMonitor = new RobloxProcessMonitor(_logger);
        _bridgeServer = new WebSocketBridgeServer(_settings.WebSocketPort, _logger);
        _hotkeyManager = new GlobalHotkeyManager(_logger);
        _coordinator = new FreecamCoordinator(
            _logger,
            () => _bridgeServer.IsConnected,
            (cmd, ct) => _bridgeServer.SendCommandWithAckAsync(cmd, ct));

        PopulateSettingsControls();
        WireEvents();

        _isInitializing = false;

        Loaded += OnWindowLoaded;
        Closing += OnWindowClosing;

        if (recoveredInvalidSettings)
        {
            ShowNotice("Invalid settings file was backed up and replaced with safe defaults.");
        }
    }

    private void PopulateSettingsControls()
    {
        HotkeyComboBox.ItemsSource = AppSettings.AllowedHotkeys.OrderBy(k => k).ToList();
        ThemeComboBox.ItemsSource = Enum.GetValues<AppTheme>();

        StartMinimizedCheckBox.IsChecked = _settings.StartMinimized;
        LaunchWithWindowsCheckBox.IsChecked = _settings.LaunchWithWindows;
        NotificationsCheckBox.IsChecked = _settings.NotificationsEnabled;
        HotkeyComboBox.SelectedItem = _settings.ToggleHotkey;
        CtrlModifierCheckBox.IsChecked = _settings.RequireCtrlModifier;
        ShiftModifierCheckBox.IsChecked = _settings.RequireShiftModifier;
        AltModifierCheckBox.IsChecked = _settings.RequireAltModifier;
        SpeedSlider.Value = _settings.MovementSpeed;
        SensitivitySlider.Value = _settings.LookSensitivity;
        ThemeComboBox.SelectedItem = _settings.Theme;

        SpeedValueText.Text = $"{_settings.MovementSpeed:0} studs/s";
        SensitivityLabel.Text = $"Look Sensitivity: {_settings.LookSensitivity:0.00}";
        ShortcutDisplayText.Text = GlobalHotkeyManager.FormatHotkey(_settings);
        EndpointText.Text = $"Bridge endpoint: {_bridgeServer.EndpointUrl}";
    }

    private void WireEvents()
    {
        _logger.EntryLogged += (_, entry) =>
        {
            Dispatcher.InvokeAsync(() =>
            {
                LogListBox.Items.Insert(0, entry.Formatted);
                while (LogListBox.Items.Count > 80)
                {
                    LogListBox.Items.RemoveAt(LogListBox.Items.Count - 1);
                }
            });
        };

        _notifications.NotificationRaised += (_, note) =>
        {
            Dispatcher.InvokeAsync(() => ShowNotice($"{note.Title}: {note.Message}"));
        };

        _processMonitor.ProcessChanged += (_, snapshot) =>
        {
            Dispatcher.InvokeAsync(() =>
            {
                _coordinator.UpdateEnvironment(_processMonitor.HasSeenProcess, snapshot);
                RenderState();
            });
        };

        _processMonitor.ProcessStarted += (_, snapshot) =>
        {
            var title = snapshot.Kind == RobloxProcessKind.RobloxStudio
                ? "Roblox Studio Detected"
                : "Unsupported Environment";
            _notifications.Notify(title, $"{snapshot.ProcessName} (PID {snapshot.ProcessId})");
        };

        _processMonitor.ProcessExited += (_, snapshot) =>
        {
            _notifications.Notify("Roblox Closed", $"{snapshot.ProcessName} exited.");
        };

        _bridgeServer.ControllerConnected += (_, info) =>
        {
            Dispatcher.InvokeAsync(() =>
            {
                _coordinator.UpdateEnvironment(_processMonitor.HasSeenProcess, _processMonitor.CurrentSnapshot);
                _ = _coordinator.PushConfigurationAsync(_settings);
                _notifications.Notify("Controller Connected", $"{info.Environment} — {info.PlaceName}");
                RenderState();
            });
        };

        _bridgeServer.ControllerDisconnected += (_, reason) =>
        {
            Dispatcher.InvokeAsync(() =>
            {
                _coordinator.UpdateEnvironment(_processMonitor.HasSeenProcess, _processMonitor.CurrentSnapshot, controllerDisconnectedEvent: true);
                _notifications.Notify("Controller Disconnected", reason, NotificationSeverity.Warning);
                RenderState();
            });
        };

        _bridgeServer.MessageReceived += (_, msg) =>
        {
            if (string.Equals(msg.Type, BridgeMessageTypes.StateChanged, StringComparison.Ordinal) &&
                msg.Enabled.HasValue)
            {
                Dispatcher.InvokeAsync(() =>
                {
                    _coordinator.HandleControllerStateReport(msg.Enabled.Value);
                    RenderState();
                });
            }
        };

        _coordinator.StateChanged += (_, _) =>
        {
            Dispatcher.InvokeAsync(RenderState);
        };

        _hotkeyManager.HotkeyPressed += (_, _) =>
        {
            Dispatcher.InvokeAsync(async () => await ExecuteToggleAsync());
        };
    }

    private void OnWindowLoaded(object sender, RoutedEventArgs e)
    {
        try
        {
            _bridgeServer.Start();
        }
        catch (Exception ex)
        {
            _logger.Error($"Failed starting WebSocket bridge on port {_settings.WebSocketPort}.", ex);
            ShowNotice($"Port {_settings.WebSocketPort} is unavailable: {ex.Message}");
        }

        _hotkeyManager.Register(this, _settings);
        _processMonitor.Start();
        RenderState();
    }

    private void OnWindowClosing(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        _hotkeyManager.Dispose();
        _processMonitor.Dispose();
        _bridgeServer.Dispose();
    }

    private void RenderState()
    {
        var snapshot = _processMonitor.CurrentSnapshot;
        var state = _coordinator.Status;

        RobloxStatusText.Text = CompanionStatusResolver.ToDisplayLabel(
            snapshot.IsRunning
                ? (snapshot.Kind == RobloxProcessKind.RobloxPlayer
                    ? CompanionStatusState.UnsupportedEnvironment
                    : CompanionStatusState.RobloxDetected)
                : (_processMonitor.HasSeenProcess
                    ? CompanionStatusState.RobloxClosed
                    : CompanionStatusState.RobloxNotDetected));

        var connected = _bridgeServer.IsConnected;
        ControllerStatusText.Text = connected
            ? CompanionStatusResolver.ToDisplayLabel(CompanionStatusState.CameraControllerConnected)
            : CompanionStatusResolver.ToDisplayLabel(CompanionStatusState.CameraControllerDisconnected);

        ControllerStatusText.Foreground = (Brush)Application.Current.Resources[
            connected ? "SuccessBrush" : "WarningBrush"];

        AvailabilityText.Text = connected
            ? $"Connected to {_bridgeServer.SessionInfo?.PlaceName ?? "Roblox Studio"}."
            : (state == CompanionStatusState.UnsupportedEnvironment
                ? "Unavailable in official live Roblox Player client."
                : "Unavailable — waiting for Studio plugin connection.");

        FreecamStateText.Text = _coordinator.IsFreecamEnabled ? "Enabled" : "Disabled";
        FreecamStateText.Foreground = (Brush)Application.Current.Resources[
            _coordinator.IsFreecamEnabled ? "AccentBrush" : "TextPrimaryBrush"];

        LastEventText.Text = _coordinator.LastEventMessage;
        ToggleFreecamButton.Content = _coordinator.IsFreecamEnabled ? "Disable Freecam" : "Toggle Freecam";
        ToggleFreecamButton.IsEnabled = connected;
    }

    private async Task ExecuteToggleAsync()
    {
        var result = await _coordinator.ToggleAsync();
        if (!result.Success)
        {
            ShowNotice(result.Message);
        }
        RenderState();
    }

    private void ShowNotice(string text)
    {
        NoticeText.Text = text;
    }

    private async void ToggleFreecamButton_Click(object sender, RoutedEventArgs e)
    {
        await ExecuteToggleAsync();
    }

    private void SpeedSlider_ValueChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (_isInitializing || SpeedValueText is null)
        {
            return;
        }

        SpeedValueText.Text = $"{e.NewValue:0} studs/s";
        _settings = (_settings with { MovementSpeed = e.NewValue }).Sanitize();
        _settingsStore.Save(_settings);
        if (_bridgeServer.IsConnected)
        {
            _ = _coordinator.PushConfigurationAsync(_settings);
        }
    }

    private void SensitivitySlider_ValueChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (_isInitializing || SensitivityLabel is null)
        {
            return;
        }

        SensitivityLabel.Text = $"Look Sensitivity: {e.NewValue:0.00}";
    }

    private void DashboardNavButton_Click(object sender, RoutedEventArgs e)
    {
        _settingsViewOpen = false;
        DashboardView.Visibility = Visibility.Visible;
        SettingsView.Visibility = Visibility.Collapsed;
    }

    private void SettingsNavButton_Click(object sender, RoutedEventArgs e)
    {
        _settingsViewOpen = !_settingsViewOpen;
        DashboardView.Visibility = _settingsViewOpen ? Visibility.Collapsed : Visibility.Visible;
        SettingsView.Visibility = _settingsViewOpen ? Visibility.Visible : Visibility.Collapsed;
    }

    private void SaveSettingsButton_Click(object sender, RoutedEventArgs e)
    {
        var next = new AppSettings
        {
            StartMinimized = StartMinimizedCheckBox.IsChecked == true,
            LaunchWithWindows = LaunchWithWindowsCheckBox.IsChecked == true,
            NotificationsEnabled = NotificationsCheckBox.IsChecked == true,
            ToggleHotkey = HotkeyComboBox.SelectedItem as string ?? AppSettings.DefaultHotkey,
            RequireCtrlModifier = CtrlModifierCheckBox.IsChecked == true,
            RequireShiftModifier = ShiftModifierCheckBox.IsChecked == true,
            RequireAltModifier = AltModifierCheckBox.IsChecked == true,
            MovementSpeed = SpeedSlider.Value,
            LookSensitivity = SensitivitySlider.Value,
            WebSocketPort = _settings.WebSocketPort,
            Theme = ThemeComboBox.SelectedItem is AppTheme theme ? theme : AppTheme.CharcoalDark,
            RepositoryUrl = _settings.RepositoryUrl
        }.Sanitize();

        _settings = next;
        _settingsStore.Save(_settings);
        _notifications.Enabled = _settings.NotificationsEnabled;
        StartupService.SetLaunchWithWindows(_settings.LaunchWithWindows, _logger);
        App.ApplyTheme(_settings.Theme);
        _hotkeyManager.Register(this, _settings);

        ShortcutDisplayText.Text = GlobalHotkeyManager.FormatHotkey(_settings);
        if (_bridgeServer.IsConnected)
        {
            _ = _coordinator.PushConfigurationAsync(_settings);
        }

        ShowNotice("Settings saved.");
        DashboardView.Visibility = Visibility.Visible;
        SettingsView.Visibility = Visibility.Collapsed;
        _settingsViewOpen = false;
    }

    private void ResetSettingsButton_Click(object sender, RoutedEventArgs e)
    {
        _settings = new AppSettings();
        _settingsStore.Save(_settings);
        _isInitializing = true;
        PopulateSettingsControls();
        _isInitializing = false;
        App.ApplyTheme(_settings.Theme);
        _hotkeyManager.Register(this, _settings);
        ShowNotice("Settings reset to defaults.");
    }

    private void GitHubLinkButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = _settings.RepositoryUrl,
                UseShellExecute = true
            });
        }
        catch (Exception ex)
        {
            _logger.Warn($"Could not open repository URL: {ex.Message}");
        }
    }
}
