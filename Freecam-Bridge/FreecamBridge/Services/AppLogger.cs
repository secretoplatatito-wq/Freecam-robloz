using System.IO;
using System.Text;

namespace FreecamBridge.Services;

public enum LogLevel
{
    Info,
    Warning,
    Error
}

public sealed record LogEntry(DateTimeOffset TimestampUtc, LogLevel Level, string Message)
{
    public string Formatted => $"[{TimestampUtc.ToLocalTime():HH:mm:ss}] [{Level.ToString().ToUpperInvariant()}] {Message}";
}

/// <summary>
/// Thread-safe rotating file logger persisting diagnostics to
/// %AppData%\FreecamBridge\logs\bridge-YYYY-MM-DD.log.
/// </summary>
public sealed class AppLogger : IDisposable
{
    private const int MaxInMemoryEntries = 200;
    private readonly string _logDirectory;
    private readonly object _gate = new();
    private readonly LinkedList<LogEntry> _recentEntries = new();
    private bool _disposed;

    public event EventHandler<LogEntry>? EntryLogged;

    public string LogDirectory => _logDirectory;

    public AppLogger(string? logDirectory = null)
    {
        _logDirectory = logDirectory ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "FreecamBridge",
            "logs");

        try
        {
            Directory.CreateDirectory(_logDirectory);
        }
        catch
        {
            // Continue in-memory if filesystem write is restricted.
        }
    }

    public IReadOnlyList<LogEntry> GetRecentEntries()
    {
        lock (_gate)
        {
            return _recentEntries.ToList();
        }
    }

    public void Info(string message) => Write(LogLevel.Info, message);
    public void Warn(string message) => Write(LogLevel.Warning, message);

    public void Error(string message, Exception? exception = null)
    {
        var full = exception is null ? message : $"{message} | {exception.GetType().Name}: {exception.Message}";
        Write(LogLevel.Error, full);
    }

    private void Write(LogLevel level, string message)
    {
        if (_disposed)
        {
            return;
        }

        var entry = new LogEntry(DateTimeOffset.UtcNow, level, message);

        lock (_gate)
        {
            _recentEntries.AddLast(entry);
            while (_recentEntries.Count > MaxInMemoryEntries)
            {
                _recentEntries.RemoveFirst();
            }

            try
            {
                var filePath = Path.Combine(_logDirectory, $"bridge-{DateTime.UtcNow:yyyy-MM-dd}.log");
                File.AppendAllText(filePath, entry.Formatted + Environment.NewLine, Encoding.UTF8);
            }
            catch
            {
                // Logging must never crash the application.
            }
        }

        EntryLogged?.Invoke(this, entry);
    }

    public void Dispose()
    {
        _disposed = true;
    }
}
