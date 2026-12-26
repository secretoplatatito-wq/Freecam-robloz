namespace FreecamBridge.Detection;

/// <summary>
/// Explicit companion and process detection states.
/// Process detection is intentionally decoupled from camera-controller connectivity.
/// </summary>
public enum CompanionStatusState
{
    RobloxNotDetected,
    RobloxDetected,
    CameraControllerConnected,
    CameraControllerDisconnected,
    RobloxClosed,
    UnsupportedEnvironment
}

public enum RobloxProcessKind
{
    None,
    RobloxPlayer,
    RobloxStudio
}

public sealed record ProcessSnapshot(
    bool IsRunning,
    RobloxProcessKind Kind,
    int ProcessId,
    string ProcessName,
    DateTimeOffset? StartTimeUtc,
    string? MainWindowTitle)
{
    public static readonly ProcessSnapshot Empty = new(
        IsRunning: false,
        Kind: RobloxProcessKind.None,
        ProcessId: 0,
        ProcessName: string.Empty,
        StartTimeUtc: null,
        MainWindowTitle: null);
}

public sealed record StatusTransitionEventArgs(
    CompanionStatusState PreviousState,
    CompanionStatusState CurrentState,
    ProcessSnapshot Snapshot,
    string Reason,
    DateTimeOffset TimestampUtc);

/// <summary>
/// Pure, testable state resolver ensuring process detection is never confused
/// with camera controller connectivity or unsupported live-client environments.
/// </summary>
public static class CompanionStatusResolver
{
    public static CompanionStatusState Resolve(
        bool wasPreviouslyRunning,
        ProcessSnapshot currentProcess,
        bool controllerConnected)
    {
        if (controllerConnected)
        {
            return CompanionStatusState.CameraControllerConnected;
        }

        if (!currentProcess.IsRunning)
        {
            return wasPreviouslyRunning
                ? CompanionStatusState.RobloxClosed
                : CompanionStatusState.RobloxNotDetected;
        }

        // Official live player client cannot be controlled via Studio WebStreamClient API.
        if (currentProcess.Kind == RobloxProcessKind.RobloxPlayer)
        {
            return CompanionStatusState.UnsupportedEnvironment;
        }

        return CompanionStatusState.RobloxDetected;
    }

    public static string ToDisplayLabel(CompanionStatusState state) => state switch
    {
        CompanionStatusState.RobloxNotDetected => "ROBLOX NOT DETECTED",
        CompanionStatusState.RobloxDetected => "ROBLOX DETECTED",
        CompanionStatusState.CameraControllerConnected => "CAMERA CONTROLLER CONNECTED",
        CompanionStatusState.CameraControllerDisconnected => "CAMERA CONTROLLER DISCONNECTED",
        CompanionStatusState.RobloxClosed => "ROBLOX CLOSED",
        CompanionStatusState.UnsupportedEnvironment => "UNSUPPORTED ENVIRONMENT",
        _ => "ROBLOX NOT DETECTED"
    };

    public static string ToDescription(CompanionStatusState state, ProcessSnapshot snapshot) => state switch
    {
        CompanionStatusState.RobloxNotDetected =>
            "No official Roblox Player or Roblox Studio process is currently running.",
        CompanionStatusState.RobloxDetected =>
            $"Detected {snapshot.ProcessName} (PID {snapshot.ProcessId}). Waiting for the Freecam Bridge Studio plugin to connect.",
        CompanionStatusState.CameraControllerConnected =>
            "Local WebSocket bridge connected to a compatible Roblox Studio controller.",
        CompanionStatusState.CameraControllerDisconnected =>
            "The camera controller disconnected. Original camera control remains governed by Roblox.",
        CompanionStatusState.RobloxClosed =>
            "The previously monitored Roblox process has exited.",
        CompanionStatusState.UnsupportedEnvironment =>
            $"Detected {snapshot.ProcessName} (PID {snapshot.ProcessId}). Live Roblox Player blocks external WebSocket camera APIs (no injection is performed). Use Keyboard Relay below to send Shift + P (official freecam in permitted experiences) or P (if your published game includes FreecamController.client.lua). For full bridge sync, use Roblox Studio.",
        _ => string.Empty
    };
}
