using FreecamBridge.Communication;
using FreecamBridge.Detection;
using FreecamBridge.Services;
using FreecamBridge.Settings;

namespace FreecamBridge.Freecam;

public sealed record FreecamToggleResult(bool Success, bool IsEnabled, string Message);

/// <summary>
/// Coordinates companion state transitions and strictly enforces the rule that
/// Freecam NEVER reports enabled unless the Roblox Studio controller confirms it.
/// </summary>
public sealed class FreecamCoordinator
{
    private readonly AppLogger _logger;
    private readonly Func<BridgeMessage, CancellationToken, Task<BridgeMessage?>> _sendCommand;
    private readonly Func<bool> _isControllerConnected;

    private CompanionStatusState _status = CompanionStatusState.RobloxNotDetected;
    private bool _freecamEnabled;
    private DateTimeOffset? _lastEventUtc;
    private string _lastEventMessage = "Waiting for Roblox Studio or controller handshake.";

    public CompanionStatusState Status => _status;
    public bool IsFreecamEnabled => _freecamEnabled;
    public DateTimeOffset? LastEventUtc => _lastEventUtc;
    public string LastEventMessage => _lastEventMessage;

    public event EventHandler? StateChanged;

    public FreecamCoordinator(
        AppLogger logger,
        Func<bool> isControllerConnected,
        Func<BridgeMessage, CancellationToken, Task<BridgeMessage?>> sendCommand)
    {
        _logger = logger;
        _isControllerConnected = isControllerConnected;
        _sendCommand = sendCommand;
    }

    public void UpdateEnvironment(bool wasPreviouslyRunning, ProcessSnapshot snapshot, bool controllerDisconnectedEvent = false)
    {
        var connected = _isControllerConnected();
        var nextStatus = controllerDisconnectedEvent && !connected
            ? CompanionStatusState.CameraControllerDisconnected
            : CompanionStatusResolver.Resolve(wasPreviouslyRunning, snapshot, connected);

        if (!connected && _freecamEnabled)
        {
            _freecamEnabled = false;
        }

        if (nextStatus != _status)
        {
            _status = nextStatus;
            _lastEventUtc = DateTimeOffset.UtcNow;
            _lastEventMessage = CompanionStatusResolver.ToDescription(nextStatus, snapshot);
            StateChanged?.Invoke(this, EventArgs.Empty);
        }
    }

    public void HandleControllerStateReport(bool enabled)
    {
        _freecamEnabled = enabled;
        _lastEventUtc = DateTimeOffset.UtcNow;
        _lastEventMessage = enabled
            ? "Controller confirmed freecam enabled."
            : "Controller confirmed freecam disabled and camera restored.";
        StateChanged?.Invoke(this, EventArgs.Empty);
    }

    public async Task<FreecamToggleResult> ToggleAsync(CancellationToken cancellationToken = default)
    {
        if (!_isControllerConnected())
        {
            _freecamEnabled = false;
            const string msg = "Cannot toggle freecam: no compatible camera controller is connected.";
            _logger.Warn(msg);
            _lastEventUtc = DateTimeOffset.UtcNow;
            _lastEventMessage = msg;
            StateChanged?.Invoke(this, EventArgs.Empty);
            return new FreecamToggleResult(false, false, msg);
        }

        var targetEnabled = !_freecamEnabled;
        var requestId = Guid.NewGuid().ToString("N")[..10];
        var command = BridgeProtocolSerializer.CreateSetEnabledCommand(targetEnabled, requestId);

        var ack = await _sendCommand(command, cancellationToken).ConfigureAwait(false);
        if (ack is null)
        {
            const string timeoutMsg = "No confirmation received from the controller before timeout. State unchanged.";
            _logger.Warn(timeoutMsg);
            _lastEventUtc = DateTimeOffset.UtcNow;
            _lastEventMessage = timeoutMsg;
            StateChanged?.Invoke(this, EventArgs.Empty);
            return new FreecamToggleResult(false, _freecamEnabled, timeoutMsg);
        }

        if (ack.Ok != true)
        {
            var errMsg = $"Controller rejected freecam change: {ack.Error ?? "unknown error"}.";
            _logger.Warn(errMsg);
            _lastEventUtc = DateTimeOffset.UtcNow;
            _lastEventMessage = errMsg;
            StateChanged?.Invoke(this, EventArgs.Empty);
            return new FreecamToggleResult(false, _freecamEnabled, errMsg);
        }

        _freecamEnabled = ack.Enabled ?? targetEnabled;
        _lastEventUtc = DateTimeOffset.UtcNow;
        _lastEventMessage = _freecamEnabled
            ? "Freecam enabled (confirmed by controller)."
            : "Freecam disabled and original camera restored (confirmed by controller).";

        StateChanged?.Invoke(this, EventArgs.Empty);
        return new FreecamToggleResult(true, _freecamEnabled, _lastEventMessage);
    }

    public async Task<bool> PushConfigurationAsync(AppSettings settings, CancellationToken cancellationToken = default)
    {
        if (!_isControllerConnected())
        {
            return false;
        }

        var sanitized = settings.Sanitize();
        var cmd = BridgeProtocolSerializer.CreateConfigureCommand(
            sanitized.MovementSpeed,
            sanitized.LookSensitivity,
            sanitized.ToggleHotkey,
            Guid.NewGuid().ToString("N")[..10]);

        var ack = await _sendCommand(cmd, cancellationToken).ConfigureAwait(false);
        return ack?.Ok == true;
    }
}
