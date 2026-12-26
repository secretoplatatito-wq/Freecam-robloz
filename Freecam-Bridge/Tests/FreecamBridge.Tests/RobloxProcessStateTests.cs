using FreecamBridge.Detection;
using Xunit;

namespace FreecamBridge.Tests;

public sealed class RobloxProcessStateTests
{
    [Fact]
    public void Resolve_ReturnsNotDetected_WhenNoProcessSeen()
    {
        var state = CompanionStatusResolver.Resolve(
            wasPreviouslyRunning: false,
            currentProcess: ProcessSnapshot.Empty,
            controllerConnected: false);

        Assert.Equal(CompanionStatusState.RobloxNotDetected, state);
    }

    [Fact]
    public void Resolve_ReturnsClosed_WhenPreviouslyRunningProcessExits()
    {
        var state = CompanionStatusResolver.Resolve(
            wasPreviouslyRunning: true,
            currentProcess: ProcessSnapshot.Empty,
            controllerConnected: false);

        Assert.Equal(CompanionStatusState.RobloxClosed, state);
    }

    [Fact]
    public void Resolve_ReturnsUnsupportedEnvironment_ForLiveRobloxPlayer()
    {
        var player = new ProcessSnapshot(true, RobloxProcessKind.RobloxPlayer, 4242, "RobloxPlayerBeta", DateTimeOffset.UtcNow, "Roblox");
        var state = CompanionStatusResolver.Resolve(false, player, controllerConnected: false);

        Assert.Equal(CompanionStatusState.UnsupportedEnvironment, state);
    }

    [Fact]
    public void Resolve_ReturnsRobloxDetected_ForStudioWithoutPlugin()
    {
        var studio = new ProcessSnapshot(true, RobloxProcessKind.RobloxStudio, 7777, "RobloxStudioBeta", DateTimeOffset.UtcNow, "Baseplate - Roblox Studio");
        var state = CompanionStatusResolver.Resolve(false, studio, controllerConnected: false);

        Assert.Equal(CompanionStatusState.RobloxDetected, state);
    }

    [Fact]
    public void Resolve_ReturnsConnected_OnlyWhenControllerHandshakeSucceeded()
    {
        var studio = new ProcessSnapshot(true, RobloxProcessKind.RobloxStudio, 7777, "RobloxStudioBeta", DateTimeOffset.UtcNow, "Baseplate - Roblox Studio");
        var state = CompanionStatusResolver.Resolve(true, studio, controllerConnected: true);

        Assert.Equal(CompanionStatusState.CameraControllerConnected, state);
    }
}
