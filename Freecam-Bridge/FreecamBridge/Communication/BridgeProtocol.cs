using System.Text.Json;
using System.Text.Json.Serialization;

namespace FreecamBridge.Communication;

public static class BridgeProtocolVersion
{
    public const string Current = "1.0";
}

/// <summary>
/// Typed JSON message envelope exchanged between FreecamBridge.exe
/// and the official Roblox Studio WebStreamClient plugin.
/// </summary>
public sealed record BridgeMessage
{
    [JsonPropertyName("protocol")]
    public string Protocol { get; init; } = BridgeProtocolVersion.Current;

    [JsonPropertyName("type")]
    public string Type { get; init; } = string.Empty;

    [JsonPropertyName("requestId")]
    public string? RequestId { get; init; }

    [JsonPropertyName("timestampUtc")]
    public string TimestampUtc { get; init; } = DateTimeOffset.UtcNow.ToString("O");

    [JsonPropertyName("enabled")]
    public bool? Enabled { get; init; }

    [JsonPropertyName("speed")]
    public double? Speed { get; init; }

    [JsonPropertyName("sensitivity")]
    public double? Sensitivity { get; init; }

    [JsonPropertyName("hotkey")]
    public string? Hotkey { get; init; }

    [JsonPropertyName("environment")]
    public string? Environment { get; init; }

    [JsonPropertyName("placeName")]
    public string? PlaceName { get; init; }

    [JsonPropertyName("controllerVersion")]
    public string? ControllerVersion { get; init; }

    [JsonPropertyName("ok")]
    public bool? Ok { get; init; }

    [JsonPropertyName("error")]
    public string? Error { get; init; }
}

public static class BridgeMessageTypes
{
    // Controller -> Bridge
    public const string Hello = "controller_hello";
    public const string Ack = "controller_ack";
    public const string StateChanged = "controller_state";
    public const string Pong = "pong";

    // Bridge -> Controller
    public const string Welcome = "bridge_welcome";
    public const string SetEnabled = "set_freecam";
    public const string Configure = "configure";
    public const string Ping = "ping";
}

public static class BridgeProtocolSerializer
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public static string Serialize(BridgeMessage message) =>
        JsonSerializer.Serialize(message, Options);

    public static bool TryDeserialize(string json, out BridgeMessage? message, out string? error)
    {
        message = null;
        error = null;

        if (string.IsNullOrWhiteSpace(json))
        {
            error = "Empty message payload.";
            return false;
        }

        if (json.Length > 16_384)
        {
            error = "Message payload exceeds 16KB limit.";
            return false;
        }

        try
        {
            var parsed = JsonSerializer.Deserialize<BridgeMessage>(json, Options);
            if (parsed is null || string.IsNullOrWhiteSpace(parsed.Type))
            {
                error = "Missing required 'type' field.";
                return false;
            }

            if (!string.Equals(parsed.Protocol, BridgeProtocolVersion.Current, StringComparison.Ordinal))
            {
                error = $"Unsupported protocol version '{parsed.Protocol}'. Expected '{BridgeProtocolVersion.Current}'.";
                return false;
            }

            message = parsed;
            return true;
        }
        catch (JsonException ex)
        {
            error = $"Malformed JSON: {ex.Message}";
            return false;
        }
    }

    public static BridgeMessage CreateSetEnabledCommand(bool enabled, string requestId) => new()
    {
        Type = BridgeMessageTypes.SetEnabled,
        RequestId = requestId,
        Enabled = enabled
    };

    public static BridgeMessage CreateConfigureCommand(double speed, double sensitivity, string hotkey, string requestId) => new()
    {
        Type = BridgeMessageTypes.Configure,
        RequestId = requestId,
        Speed = speed,
        Sensitivity = sensitivity,
        Hotkey = hotkey
    };

    public static BridgeMessage CreateWelcome(string requestId) => new()
    {
        Type = BridgeMessageTypes.Welcome,
        RequestId = requestId,
        Ok = true
    };
}
