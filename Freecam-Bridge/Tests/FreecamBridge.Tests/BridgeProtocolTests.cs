using FreecamBridge.Communication;
using Xunit;

namespace FreecamBridge.Tests;

public sealed class BridgeProtocolTests
{
    [Fact]
    public void SerializeAndDeserialize_SetEnabledCommand_RoundTrips()
    {
        var original = BridgeProtocolSerializer.CreateSetEnabledCommand(true, "req-101");
        var json = BridgeProtocolSerializer.Serialize(original);

        var ok = BridgeProtocolSerializer.TryDeserialize(json, out var parsed, out var error);

        Assert.True(ok, error);
        Assert.NotNull(parsed);
        Assert.Equal(BridgeMessageTypes.SetEnabled, parsed.Type);
        Assert.Equal("req-101", parsed.RequestId);
        Assert.True(parsed.Enabled);
        Assert.Equal(BridgeProtocolVersion.Current, parsed.Protocol);
    }

    [Fact]
    public void TryDeserialize_RejectsUnsupportedProtocolVersion()
    {
        var json = "{\"protocol\":\"9.9\",\"type\":\"controller_hello\"}";
        var ok = BridgeProtocolSerializer.TryDeserialize(json, out _, out var error);

        Assert.False(ok);
        Assert.Contains("Unsupported protocol version", error);
    }

    [Fact]
    public void TryDeserialize_RejectsMalformedOrEmptyJson()
    {
        Assert.False(BridgeProtocolSerializer.TryDeserialize("", out _, out _));
        Assert.False(BridgeProtocolSerializer.TryDeserialize("{not valid", out _, out _));
        Assert.False(BridgeProtocolSerializer.TryDeserialize("{\"protocol\":\"1.0\"}", out _, out _));
    }

    [Fact]
    public void ComputeWebSocketAcceptKey_MatchesRfc6455Vector()
    {
        const string clientKey = "dGhlIHNhbXBsZSBub25jZQ==";
        const string expected = "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=";

        Assert.Equal(expected, WebSocketBridgeServer.ComputeWebSocketAcceptKey(clientKey));
    }
}
