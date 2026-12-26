using System.Diagnostics;
using FreecamBridge.Services;

namespace FreecamBridge.Detection;

/// <summary>
/// Low-CPU event-driven monitor for official Roblox desktop processes
/// (RobloxStudioBeta and RobloxPlayerBeta). Prevents duplicate notifications
/// and cleanly handles crashes and restarts.
/// </summary>
public sealed class RobloxProcessMonitor : IDisposable
{
    private static readonly string[] StudioProcessNames = ["RobloxStudioBeta"];
    private static readonly string[] PlayerProcessNames = ["RobloxPlayerBeta", "Windows10Universal"];

    private readonly AppLogger _logger;
    private readonly TimeSpan _pollInterval;
    private readonly object _gate = new();

    private CancellationTokenSource? _cts;
    private Task? _monitorTask;
    private ProcessSnapshot _lastSnapshot = ProcessSnapshot.Empty;
    private int _lastNotifiedPid;
    private bool _hasSeenProcess;
    private bool _disposed;

    public event EventHandler<ProcessSnapshot>? ProcessChanged;
    public event EventHandler<ProcessSnapshot>? ProcessStarted;
    public event EventHandler<ProcessSnapshot>? ProcessExited;

    public ProcessSnapshot CurrentSnapshot
    {
        get
        {
            lock (_gate)
            {
                return _lastSnapshot;
            }
        }
    }

    public bool HasSeenProcess
    {
        get
        {
            lock (_gate)
            {
                return _hasSeenProcess;
            }
        }
    }

    public RobloxProcessMonitor(AppLogger logger, TimeSpan? pollInterval = null)
    {
        _logger = logger;
        _pollInterval = pollInterval ?? TimeSpan.FromMilliseconds(1500);
    }

    public void Start()
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        lock (_gate)
        {
            if (_monitorTask is not null)
            {
                return;
            }

            _cts = new CancellationTokenSource();
            _monitorTask = Task.Run(() => MonitorLoopAsync(_cts.Token));
        }

        _logger.Info($"Roblox process monitor started (interval: {_pollInterval.TotalMilliseconds:0}ms).");
    }

    public void Stop()
    {
        CancellationTokenSource? cts;
        Task? task;
        lock (_gate)
        {
            cts = _cts;
            task = _monitorTask;
            _cts = null;
            _monitorTask = null;
        }

        if (cts is null)
        {
            return;
        }

        try
        {
            cts.Cancel();
            task?.Wait(TimeSpan.FromSeconds(2));
        }
        catch (AggregateException)
        {
            // Expected on cancellation during shutdown.
        }
        finally
        {
            cts.Dispose();
        }

        _logger.Info("Roblox process monitor stopped.");
    }

    public ProcessSnapshot ScanOnce()
    {
        var snapshot = CaptureSnapshot();
        ApplySnapshot(snapshot);
        return snapshot;
    }

    private async Task MonitorLoopAsync(CancellationToken token)
    {
        using var timer = new PeriodicTimer(_pollInterval);
        ScanOnce();

        try
        {
            while (await timer.WaitForNextTickAsync(token).ConfigureAwait(false))
            {
                ScanOnce();
            }
        }
        catch (OperationCanceledException)
        {
            // Clean stop.
        }
        catch (Exception ex)
        {
            _logger.Error("Unexpected error in Roblox process monitor loop.", ex);
        }
    }

    private void ApplySnapshot(ProcessSnapshot next)
    {
        ProcessSnapshot previous;
        bool shouldEmitStarted = false;
        bool shouldEmitExited = false;
        bool shouldEmitChanged = false;

        lock (_gate)
        {
            previous = _lastSnapshot;

            if (next.IsRunning && !previous.IsRunning)
            {
                _hasSeenProcess = true;
                shouldEmitChanged = true;
                if (_lastNotifiedPid != next.ProcessId)
                {
                    _lastNotifiedPid = next.ProcessId;
                    shouldEmitStarted = true;
                }
            }
            else if (next.IsRunning && previous.IsRunning &&
                     (next.ProcessId != previous.ProcessId || next.Kind != previous.Kind))
            {
                // Process restarted or switched between Studio and Player.
                _hasSeenProcess = true;
                shouldEmitChanged = true;
                if (_lastNotifiedPid != next.ProcessId)
                {
                    _lastNotifiedPid = next.ProcessId;
                    shouldEmitStarted = true;
                }
            }
            else if (!next.IsRunning && previous.IsRunning)
            {
                _lastNotifiedPid = 0;
                shouldEmitChanged = true;
                shouldEmitExited = true;
            }
            else if (next.IsRunning && !string.Equals(next.MainWindowTitle, previous.MainWindowTitle, StringComparison.Ordinal))
            {
                shouldEmitChanged = true;
            }

            _lastSnapshot = next;
        }

        if (shouldEmitStarted)
        {
            _logger.Info($"Detected {next.ProcessName} (PID {next.ProcessId}, kind={next.Kind}).");
            ProcessStarted?.Invoke(this, next);
        }

        if (shouldEmitExited)
        {
            _logger.Info($"Monitored process exited: {previous.ProcessName} (PID {previous.ProcessId}).");
            ProcessExited?.Invoke(this, previous);
        }

        if (shouldEmitChanged)
        {
            ProcessChanged?.Invoke(this, next);
        }
    }

    private static ProcessSnapshot CaptureSnapshot()
    {
        // Prefer Roblox Studio when both are open, since Studio hosts the supported plugin interface.
        var studio = FindFirstProcess(StudioProcessNames, RobloxProcessKind.RobloxStudio);
        if (studio.IsRunning)
        {
            return studio;
        }

        return FindFirstProcess(PlayerProcessNames, RobloxProcessKind.RobloxPlayer);
    }

    private static ProcessSnapshot FindFirstProcess(string[] names, RobloxProcessKind kind)
    {
        foreach (var name in names)
        {
            Process[] processes;
            try
            {
                processes = Process.GetProcessesByName(name);
            }
            catch
            {
                continue;
            }

            try
            {
                foreach (var process in processes)
                {
                    try
                    {
                        if (process.HasExited)
                        {
                            continue;
                        }

                        DateTimeOffset? startTime = null;
                        try
                        {
                            startTime = new DateTimeOffset(process.StartTime.ToUniversalTime(), TimeSpan.Zero);
                        }
                        catch
                        {
                            // Access denied on protected/elevated process metadata is non-fatal.
                        }

                        string? title = null;
                        try
                        {
                            title = string.IsNullOrWhiteSpace(process.MainWindowTitle)
                                ? null
                                : process.MainWindowTitle;
                        }
                        catch
                        {
                            // Ignore transient handle errors.
                        }

                        return new ProcessSnapshot(
                            IsRunning: true,
                            Kind: kind,
                            ProcessId: process.Id,
                            ProcessName: process.ProcessName,
                            StartTimeUtc: startTime,
                            MainWindowTitle: title);
                    }
                    catch
                    {
                        // Process exited mid-inspection; move on.
                    }
                }
            }
            finally
            {
                foreach (var process in processes)
                {
                    process.Dispose();
                }
            }
        }

        return ProcessSnapshot.Empty;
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
