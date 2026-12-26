using System.Buffers.Binary;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using FreecamBridge.Services;

namespace FreecamBridge.Communication;

public sealed record ControllerSessionInfo(
    string Environment,
    string PlaceName,
    string ControllerVersion,
    DateTimeOffset ConnectedAtUtc);

/// <summary>
/// Loopback-only RFC 6455 WebSocket server built on TcpListener so it runs
/// without Administrator privileges or Windows http.sys URL ACL registration.
/// Accepts connections from Roblox Studio's official HttpService:CreateWebStreamClient API.
/// </summary>
public sealed class WebSocketBridgeServer : IDisposable
{
    private const string WebSocketGuid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private const string ExpectedPath = "/freecam";
    private static readonly TimeSpan CommandTimeout = TimeSpan.FromSeconds(4);

    private readonly AppLogger _logger;
    private readonly int _port;
    private readonly object _clientGate = new();
    private readonly Dictionary<string, TaskCompletionSource<BridgeMessage>> _pendingAcks = new();

    private TcpListener? _listener;
    private CancellationTokenSource? _cts;
    private Task? _acceptTask;
    private NetworkStream? _activeStream;
    private TcpClient? _activeClient;
    private ControllerSessionInfo? _sessionInfo;
    private bool _disposed;

    public bool IsConnected
    {
        get
        {
            lock (_clientGate)
            {
                return _activeClient is { Connected: true } && _sessionInfo is not null;
            }
        }
    }

    public ControllerSessionInfo? SessionInfo
    {
        get
        {
            lock (_clientGate)
            {
                return _sessionInfo;
            }
        }
    }

    public int Port => _port;
    public string EndpointUrl => $"ws://127.0.0.1:{_port}{ExpectedPath}";

    public event EventHandler<ControllerSessionInfo>? ControllerConnected;
    public event EventHandler<string>? ControllerDisconnected;
    public event EventHandler<BridgeMessage>? MessageReceived;

    public WebSocketBridgeServer(int port, AppLogger logger)
    {
        _port = port;
        _logger = logger;
    }

    public void Start()
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        if (_listener is not null)
        {
            return;
        }

        _cts = new CancellationTokenSource();
        _listener = new TcpListener(IPAddress.Loopback, _port);
        _listener.Start();
        _acceptTask = Task.Run(() => AcceptLoopAsync(_cts.Token));
        _logger.Info($"WebSocket bridge listening on {EndpointUrl}");
    }

    public void Stop()
    {
        var cts = _cts;
        var listener = _listener;
        _cts = null;
        _listener = null;

        try
        {
            cts?.Cancel();
            listener?.Stop();
        }
        catch
        {
            // Ignore errors while tearing down listener.
        }

        DisconnectActiveClient("Server shutting down.");

        try
        {
            _acceptTask?.Wait(TimeSpan.FromSeconds(2));
        }
        catch
        {
            // Expected on shutdown.
        }

        cts?.Dispose();
    }

    public async Task<BridgeMessage?> SendCommandWithAckAsync(
        BridgeMessage command,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(command.RequestId))
        {
            throw new ArgumentException("Command must specify a non-empty RequestId.", nameof(command));
        }

        var tcs = new TaskCompletionSource<BridgeMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        lock (_clientGate)
        {
            if (_activeStream is null)
            {
                return null;
            }

            _pendingAcks[command.RequestId] = tcs;
        }

        try
        {
            var sent = await SendRawTextAsync(BridgeProtocolSerializer.Serialize(command), cancellationToken)
                .ConfigureAwait(false);
            if (!sent)
            {
                return null;
            }

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(CommandTimeout);

            try
            {
                return await tcs.Task.WaitAsync(timeoutCts.Token).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                _logger.Warn($"Timed out waiting for controller ACK on request {command.RequestId}.");
                return null;
            }
        }
        finally
        {
            lock (_clientGate)
            {
                _pendingAcks.Remove(command.RequestId);
            }
        }
    }

    private async Task AcceptLoopAsync(CancellationToken token)
    {
        while (!token.IsCancellationRequested && _listener is not null)
        {
            TcpClient client;
            try
            {
                client = await _listener.AcceptTcpClientAsync(token).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.Error("Error accepting WebSocket connection.", ex);
                continue;
            }

            _ = Task.Run(() => HandleClientAsync(client, token), token);
        }
    }

    private async Task HandleClientAsync(TcpClient client, CancellationToken token)
    {
        using (client)
        {
            client.NoDelay = true;
            await using var stream = client.GetStream();

            var request = await ReadHttpRequestAsync(stream, token).ConfigureAwait(false);
            if (request is null)
            {
                return;
            }

            if (request.Path.Equals("/health", StringComparison.OrdinalIgnoreCase))
            {
                var body = $"{{\"status\":\"ok\",\"protocol\":\"{BridgeProtocolVersion.Current}\",\"connected\":{IsConnected.ToString().ToLowerInvariant()}}}";
                var response = $"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {Encoding.UTF8.GetByteCount(body)}\r\nConnection: close\r\n\r\n{body}";
                await stream.WriteAsync(Encoding.UTF8.GetBytes(response), token).ConfigureAwait(false);
                return;
            }

            if (!request.Path.Equals(ExpectedPath, StringComparison.OrdinalIgnoreCase) ||
                !request.Headers.TryGetValue("sec-websocket-key", out var wsKey))
            {
                var notFound = Encoding.ASCII.GetBytes("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
                await stream.WriteAsync(notFound, token).ConfigureAwait(false);
                return;
            }

            var acceptKey = ComputeWebSocketAcceptKey(wsKey);
            var upgrade =
                "HTTP/1.1 101 Switching Protocols\r\n" +
                "Upgrade: websocket\r\n" +
                "Connection: Upgrade\r\n" +
                $"Sec-WebSocket-Accept: {acceptKey}\r\n\r\n";

            await stream.WriteAsync(Encoding.ASCII.GetBytes(upgrade), token).ConfigureAwait(false);

            DisconnectActiveClient("Replaced by a newer controller session.");

            lock (_clientGate)
            {
                _activeClient = client;
                _activeStream = stream;
                _sessionInfo = null;
            }

            _logger.Info("Incoming WebSocket client upgraded; awaiting controller_hello handshake.");

            try
            {
                while (!token.IsCancellationRequested && client.Connected)
                {
                    var frame = await ReadFrameAsync(stream, token).ConfigureAwait(false);
                    if (frame is null || frame.Opcode == 0x8)
                    {
                        break;
                    }

                    if (frame.Opcode == 0x9) // Ping
                    {
                        await SendFrameAsync(stream, 0xA, frame.Payload, token).ConfigureAwait(false);
                        continue;
                    }

                    if (frame.Opcode != 0x1) // Text
                    {
                        continue;
                    }

                    var json = Encoding.UTF8.GetString(frame.Payload);
                    if (!BridgeProtocolSerializer.TryDeserialize(json, out var message, out var error) || message is null)
                    {
                        _logger.Warn($"Rejected invalid controller message: {error}");
                        continue;
                    }

                    await HandleProtocolMessageAsync(message, token).ConfigureAwait(false);
                }
            }
            catch (OperationCanceledException)
            {
                // Normal shutdown.
            }
            catch (IOException)
            {
                // Client disconnected abruptly.
            }
            catch (Exception ex)
            {
                _logger.Error("WebSocket client loop error.", ex);
            }
            finally
            {
                lock (_clientGate)
                {
                    if (ReferenceEquals(_activeClient, client))
                    {
                        DisconnectActiveClientLocked("Controller closed the connection.");
                    }
                }
            }
        }
    }

    private async Task HandleProtocolMessageAsync(BridgeMessage message, CancellationToken token)
    {
        if (string.Equals(message.Type, BridgeMessageTypes.Hello, StringComparison.Ordinal))
        {
            var info = new ControllerSessionInfo(
                Environment: message.Environment ?? "RobloxStudio",
                PlaceName: message.PlaceName ?? "Untitled Experience",
                ControllerVersion: message.ControllerVersion ?? "1.0.0",
                ConnectedAtUtc: DateTimeOffset.UtcNow);

            lock (_clientGate)
            {
                _sessionInfo = info;
            }

            _logger.Info($"Controller handshake completed ({info.Environment}, place='{info.PlaceName}', v{info.ControllerVersion}).");
            await SendRawTextAsync(
                BridgeProtocolSerializer.Serialize(BridgeProtocolSerializer.CreateWelcome(message.RequestId ?? Guid.NewGuid().ToString("N")[..8])),
                token).ConfigureAwait(false);

            ControllerConnected?.Invoke(this, info);
            return;
        }

        if (string.Equals(message.Type, BridgeMessageTypes.Ack, StringComparison.Ordinal) &&
            !string.IsNullOrWhiteSpace(message.RequestId))
        {
            TaskCompletionSource<BridgeMessage>? pending;
            lock (_clientGate)
            {
                _pendingAcks.TryGetValue(message.RequestId, out pending);
            }

            pending?.TrySetResult(message);
        }

        MessageReceived?.Invoke(this, message);
    }

    private async Task<bool> SendRawTextAsync(string text, CancellationToken token)
    {
        NetworkStream? stream;
        lock (_clientGate)
        {
            stream = _activeStream;
        }

        if (stream is null)
        {
            return false;
        }

        try
        {
            var payload = Encoding.UTF8.GetBytes(text);
            await SendFrameAsync(stream, 0x1, payload, token).ConfigureAwait(false);
            return true;
        }
        catch (Exception ex)
        {
            _logger.Warn($"Failed sending WebSocket message: {ex.Message}");
            DisconnectActiveClient("Send failed.");
            return false;
        }
    }

    private void DisconnectActiveClient(string reason)
    {
        lock (_clientGate)
        {
            DisconnectActiveClientLocked(reason);
        }
    }

    private void DisconnectActiveClientLocked(string reason)
    {
        var hadSession = _sessionInfo is not null;
        _sessionInfo = null;
        _activeStream = null;
        _activeClient = null;

        foreach (var pending in _pendingAcks.Values)
        {
            pending.TrySetCanceled();
        }
        _pendingAcks.Clear();

        if (hadSession)
        {
            _logger.Info($"Controller disconnected: {reason}");
            ControllerDisconnected?.Invoke(this, reason);
        }
    }

    public static string ComputeWebSocketAcceptKey(string clientKey)
    {
        var combined = clientKey.Trim() + WebSocketGuid;
        var hash = SHA1.HashData(Encoding.ASCII.GetBytes(combined));
        return Convert.ToBase64String(hash);
    }

    private sealed record HttpUpgradeRequest(string Path, Dictionary<string, string> Headers);
    private sealed record WebSocketFrame(byte Opcode, byte[] Payload);

    private static async Task<HttpUpgradeRequest?> ReadHttpRequestAsync(NetworkStream stream, CancellationToken token)
    {
        var buffer = new byte[4096];
        var read = await stream.ReadAsync(buffer, token).ConfigureAwait(false);
        if (read <= 0)
        {
            return null;
        }

        var text = Encoding.ASCII.GetString(buffer, 0, read);
        var lines = text.Split("\r\n", StringSplitOptions.RemoveEmptyEntries);
        if (lines.Length == 0)
        {
            return null;
        }

        var requestLine = lines[0].Split(' ');
        if (requestLine.Length < 2)
        {
            return null;
        }

        var path = requestLine[1].Split('?')[0];
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (int i = 1; i < lines.Length; i++)
        {
            var idx = lines[i].IndexOf(':');
            if (idx <= 0)
            {
                continue;
            }

            headers[lines[i][..idx].Trim()] = lines[i][(idx + 1)..].Trim();
        }

        return new HttpUpgradeRequest(path, headers);
    }

    private static async Task<WebSocketFrame?> ReadFrameAsync(NetworkStream stream, CancellationToken token)
    {
        var header = new byte[2];
        if (!await ReadExactAsync(stream, header, token).ConfigureAwait(false))
        {
            return null;
        }

        byte opcode = (byte)(header[0] & 0x0F);
        bool masked = (header[1] & 0x80) != 0;
        long length = header[1] & 0x7F;

        if (length == 126)
        {
            var ext = new byte[2];
            if (!await ReadExactAsync(stream, ext, token).ConfigureAwait(false))
            {
                return null;
            }
            length = BinaryPrimitives.ReadUInt16BigEndian(ext);
        }
        else if (length == 127)
        {
            var ext = new byte[8];
            if (!await ReadExactAsync(stream, ext, token).ConfigureAwait(false))
            {
                return null;
            }
            length = (long)BinaryPrimitives.ReadUInt64BigEndian(ext);
        }

        if (length is < 0 or > 65_536)
        {
            return null;
        }

        var maskKey = new byte[4];
        if (masked && !await ReadExactAsync(stream, maskKey, token).ConfigureAwait(false))
        {
            return null;
        }

        var payload = new byte[length];
        if (length > 0 && !await ReadExactAsync(stream, payload, token).ConfigureAwait(false))
        {
            return null;
        }

        if (masked)
        {
            for (int i = 0; i < payload.Length; i++)
            {
                payload[i] ^= maskKey[i % 4];
            }
        }

        return new WebSocketFrame(opcode, payload);
    }

    private static async Task SendFrameAsync(NetworkStream stream, byte opcode, byte[] payload, CancellationToken token)
    {
        using var frame = new MemoryStream(payload.Length + 10);
        frame.WriteByte((byte)(0x80 | (opcode & 0x0F)));

        if (payload.Length <= 125)
        {
            frame.WriteByte((byte)payload.Length);
        }
        else if (payload.Length <= ushort.MaxValue)
        {
            frame.WriteByte(126);
            Span<byte> lenBytes = stackalloc byte[2];
            BinaryPrimitives.WriteUInt16BigEndian(lenBytes, (ushort)payload.Length);
            frame.Write(lenBytes);
        }
        else
        {
            frame.WriteByte(127);
            Span<byte> lenBytes = stackalloc byte[8];
            BinaryPrimitives.WriteUInt64BigEndian(lenBytes, (ulong)payload.Length);
            frame.Write(lenBytes);
        }

        if (payload.Length > 0)
        {
            frame.Write(payload);
        }

        var bytes = frame.ToArray();
        await stream.WriteAsync(bytes, token).ConfigureAwait(false);
        await stream.FlushAsync(token).ConfigureAwait(false);
    }

    private static async Task<bool> ReadExactAsync(NetworkStream stream, byte[] buffer, CancellationToken token)
    {
        int offset = 0;
        while (offset < buffer.Length)
        {
            var read = await stream.ReadAsync(buffer.AsMemory(offset, buffer.Length - offset), token).ConfigureAwait(false);
            if (read == 0)
            {
                return false;
            }
            offset += read;
        }
        return true;
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        Stop();
    }
}
