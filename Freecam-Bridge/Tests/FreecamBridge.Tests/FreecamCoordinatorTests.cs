using System.IO;
using FreecamBridge.Communication;
using FreecamBridge.Freecam;
using FreecamBridge.Services;
using Xunit;

namespace FreecamBridge.Tests;

public sealed class FreecamCoordinatorTests
{
    [Fact]
    public async Task ToggleAsync_RefusesToEnable_WhenControllerDisconnected()
    {
        using var logger = new AppLogger(Path.Combine(Path.GetTempPath(), $"fc-log-{Guid.NewGuid():N}"));
        var coordinator = new FreecamCoordinator(
            logger,
            isControllerConnected: () => false,
            sendCommand: (_, _) => Task.FromResult<BridgeMessage?>(null));

        var result = await coordinator.ToggleAsync();

        Assert.False(result.Success);
        Assert.False(result.IsEnabled);
        Assert.False(coordinator.IsFreecamEnabled);
    }

    [Fact]
    public async Task ToggleAsync_EnablesOnlyAfterPositiveControllerAck()
    {
        using var logger = new AppLogger(Path.Combine(Path.GetTempPath(), $"fc-log-{Guid.NewGuid():N}"));
        var coordinator = new FreecamCoordinator(
            logger,
            isControllerConnected: () => true,
            sendCommand: (cmd, _) => Task.FromResult<BridgeMessage?>(new BridgeMessage
            {
                Type = BridgeMessageTypes.Ack,
                RequestId = cmd.RequestId,
                Enabled = cmd.Enabled,
                Ok = true
            }));

        var result = await coordinator.ToggleAsync();

        Assert.True(result.Success);
        Assert.True(result.IsEnabled);
        Assert.True(coordinator.IsFreecamEnabled);
    }

    [Fact]
    public async Task ToggleAsync_DoesNotFlipState_WhenControllerTimesOut()
    {
        using var logger = new AppLogger(Path.Combine(Path.GetTempPath(), $"fc-log-{Guid.NewGuid():N}"));
        var coordinator = new FreecamCoordinator(
            logger,
            isControllerConnected: () => true,
            sendCommand: (_, _) => Task.FromResult<BridgeMessage?>(null));

        var result = await coordinator.ToggleAsync();

        Assert.False(result.Success);
        Assert.False(result.IsEnabled);
        Assert.False(coordinator.IsFreecamEnabled);
    }
}
