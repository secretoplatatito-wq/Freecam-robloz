namespace FreecamBridge.Services;

public enum NotificationSeverity
{
    Info,
    Success,
    Warning,
    Error
}

public sealed record AppNotification(
    string Id,
    string Title,
    string Message,
    NotificationSeverity Severity,
    DateTimeOffset TimestampUtc);

/// <summary>
/// Centralized in-app notification dispatcher honoring user notification preferences.
/// Avoids spamming duplicate messages inside a short deduplication window.
/// </summary>
public sealed class NotificationService
{
    private readonly object _gate = new();
    private readonly TimeSpan _dedupWindow = TimeSpan.FromSeconds(5);
    private string _lastSignature = string.Empty;
    private DateTimeOffset _lastTimestamp = DateTimeOffset.MinValue;

    public bool Enabled { get; set; } = true;
    public event EventHandler<AppNotification>? NotificationRaised;

    public void Notify(string title, string message, NotificationSeverity severity = NotificationSeverity.Info)
    {
        if (!Enabled && severity != NotificationSeverity.Error)
        {
            return;
        }

        var signature = $"{severity}|{title}|{message}";
        var now = DateTimeOffset.UtcNow;

        lock (_gate)
        {
            if (string.Equals(_lastSignature, signature, StringComparison.Ordinal) &&
                now - _lastTimestamp < _dedupWindow)
            {
                return;
            }

            _lastSignature = signature;
            _lastTimestamp = now;
        }

        var notification = new AppNotification(
            Guid.NewGuid().ToString("N")[..8],
            title,
            message,
            severity,
            now);

        NotificationRaised?.Invoke(this, notification);
    }
}
