import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderGit2,
  Monitor,
  Power,
  ShieldAlert,
} from 'lucide-react';
import {
  type CompanionSettings,
  type CompanionStatusState,
  evaluateFreecamToggle,
  formatHotkey,
  PROTOCOL_VERSION,
  type ProcessSnapshot,
  resolveCompanionStatus,
} from '../lib/bridgeProtocol';

type SimulationScenario = 'none' | 'player' | 'studio' | 'studio_connected' | 'closed';

interface LogEntry {
  id: string;
  time: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
}

interface CompanionDashboardProps {
  settings: CompanionSettings;
  onUpdateSpeed: (speed: number) => void;
  onNavigateRepo: () => void;
  onNavigateBuild: () => void;
  repoSummary: { fileCount: number; totalBytes: number } | null;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', { hour12: false });
}

export function CompanionDashboard({
  settings,
  onUpdateSpeed,
  onNavigateRepo,
  onNavigateBuild,
  repoSummary,
}: CompanionDashboardProps) {
  const [scenario, setScenario] = useState<SimulationScenario>('none');
  const [wasPreviouslyRunning, setWasPreviouslyRunning] = useState(false);
  const [freecamEnabled, setFreecamEnabled] = useState(false);
  const [simulateTimeout, setSimulateTimeout] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [lastEvent, setLastEvent] = useState(
    'Waiting for Roblox Studio or controller handshake.'
  );
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init-1',
      time: nowTimeLabel(),
      level: 'INFO',
      message: `Bridge preview initialized (endpoint ws://127.0.0.1:${settings.webSocketPort}/freecam).`,
    },
    {
      id: 'init-2',
      time: nowTimeLabel(),
      level: 'INFO',
      message: 'Interactive preview simulates Windows process states; actual exe runs locally via .NET 10 WPF.',
    },
  ]);

  const [payloadDraft, setPayloadDraft] = useState(() =>
    JSON.stringify(
      {
        protocol: PROTOCOL_VERSION,
        type: 'controller_hello',
        environment: 'RobloxStudio',
        placeName: 'Baseplate',
        controllerVersion: '1.0.0',
        timestampUtc: '2026-12-26T13:00:00Z',
      },
      null,
      2
    )
  );
  const [validationResult, setValidationResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const snapshot: ProcessSnapshot =
    scenario === 'player'
      ? { isRunning: true, kind: 'player', processId: 14820, processName: 'RobloxPlayerBeta' }
      : scenario === 'studio' || scenario === 'studio_connected'
      ? { isRunning: true, kind: 'studio', processId: 22194, processName: 'RobloxStudioBeta' }
      : { isRunning: false, kind: 'none', processId: 0, processName: '' };

  const controllerConnected = scenario === 'studio_connected';

  const status: CompanionStatusState = resolveCompanionStatus(
    wasPreviouslyRunning || scenario === 'closed',
    snapshot,
    controllerConnected
  );

  const pushLog = useCallback((level: LogEntry['level'], message: string) => {
    setLogs((prev) => [
      { id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, time: nowTimeLabel(), level, message },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const handleSelectScenario = (next: SimulationScenario) => {
    const prevConnected = scenario === 'studio_connected';
    setScenario(next);

    if (next === 'studio' || next === 'studio_connected' || next === 'player') {
      setWasPreviouslyRunning(true);
    }

    if (next !== 'studio_connected' && freecamEnabled) {
      setFreecamEnabled(false);
    }

    if (next === 'none') {
      setWasPreviouslyRunning(false);
      setLastEvent('No official Roblox process detected.');
      pushLog('INFO', 'State -> ROBLOX NOT DETECTED');
    } else if (next === 'player') {
      setLastEvent(
        'Detected RobloxPlayerBeta. Live Roblox Player blocks external WebSocket camera APIs (no injection is performed). In permitted experiences, use Roblox’s built-in Shift + P shortcut; for Freecam Bridge, open Roblox Studio.'
      );
      pushLog('WARN', 'Detected RobloxPlayerBeta -> UNSUPPORTED ENVIRONMENT (use Shift+P if permitted, or Roblox Studio).');
    } else if (next === 'studio') {
      const msg = prevConnected
        ? 'CAMERA CONTROLLER DISCONNECTED — Studio process remains open.'
        : 'Detected RobloxStudioBeta (PID 22194). Waiting for FreecamBridgePlugin handshake.';
      setLastEvent(msg);
      pushLog(prevConnected ? 'WARN' : 'INFO', msg);
    } else if (next === 'studio_connected') {
      setLastEvent('Controller handshake completed (RobloxStudio, place="Baseplate", v1.0.0).');
      pushLog('INFO', 'Received controller_hello; sent bridge_welcome (CAMERA CONTROLLER CONNECTED).');
    } else if (next === 'closed') {
      setLastEvent('Previously monitored Roblox process exited.');
      pushLog('INFO', 'State -> ROBLOX CLOSED');
    }
  };

  const handleToggleFreecam = useCallback(async () => {
    setIsToggling(true);

    if (!controllerConnected && snapshot.kind === 'player') {
      await new Promise((r) => setTimeout(r, 120));
      const msg =
        'Keyboard Relay: sent Shift + P to RobloxPlayerBeta (PID 14820). Live client provides no confirmation back; works only in permitted experiences or published places with FreecamController.client.lua.';
      setLastEvent(msg);
      pushLog('INFO', msg);
      setIsToggling(false);
      return;
    }

    const target = !freecamEnabled;
    const reqId = `req-${Math.random().toString(16).slice(2, 8)}`;

    if (controllerConnected) {
      pushLog('INFO', `Sent set_freecam (enabled=${String(target)}, requestId=${reqId}). Awaiting controller_ack...`);
    }

    await new Promise((r) => setTimeout(r, simulateTimeout ? 450 : 120));

    const outcome = evaluateFreecamToggle(
      controllerConnected,
      freecamEnabled,
      simulateTimeout
        ? { received: false }
        : { received: true, ok: true, enabled: target }
    );

    setFreecamEnabled(outcome.nextEnabled);
    setLastEvent(outcome.reason);
    pushLog(outcome.success ? 'INFO' : 'WARN', outcome.reason);
    setIsToggling(false);
  }, [controllerConnected, freecamEnabled, pushLog, simulateTimeout, snapshot.kind]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const hotkeyMatch = event.key.toUpperCase() === settings.toggleHotkey.toUpperCase();
      if (!hotkeyMatch) return;
      if (settings.requireCtrlModifier !== event.ctrlKey) return;
      if (settings.requireShiftModifier !== event.shiftKey) return;
      if (settings.requireAltModifier !== event.altKey) return;

      event.preventDefault();
      void handleToggleFreecam();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFreecam, settings]);

  const handleValidatePayload = async () => {
    try {
      const res = await fetch('/api/protocol/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: payloadDraft }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; message?: { type: string } };
      if (data.ok) {
        setValidationResult({
          ok: true,
          message: `Valid v${PROTOCOL_VERSION} envelope (type: ${data.message?.type ?? 'unknown'}).`,
        });
        pushLog('INFO', `Validated JSON frame '${data.message?.type ?? ''}' via /api/protocol/validate.`);
      } else {
        setValidationResult({ ok: false, message: data.error ?? 'Invalid payload.' });
        pushLog('WARN', `Rejected JSON frame: ${data.error ?? 'invalid payload'}`);
      }
    } catch {
      setValidationResult({ ok: false, message: 'Could not reach validation endpoint.' });
    }
  };

  const statusToneClass =
    status === 'CAMERA CONTROLLER CONNECTED'
      ? 'text-emerald-600 dark:text-emerald-400'
      : status === 'UNSUPPORTED ENVIRONMENT' || status === 'CAMERA CONTROLLER DISCONNECTED'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-[var(--fb-text)]';

  const hotkeyDisplay = formatHotkey(settings);

  return (
    <div className="space-y-8">
      {/* Intro & Honest Scope */}
      <section className="flex flex-col gap-5 border-b border-[var(--fb-border)] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2.5">
          <p className="text-xs font-medium text-[var(--fb-muted)]">
            Windows x64 Companion · .NET 10 WPF · Roblox Studio Luau · v1.0.0
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--fb-text)] [text-wrap:balance]">
            Complete Freecam Bridge source, protocol workbench, and desktop preview
          </h1>
          <p className="text-sm leading-relaxed text-[var(--fb-muted)]">
            Inspect every C#/.NET 10 WPF module, Luau camera controller, Studio WebSocket plugin, xUnit test suite, and GitHub Actions release workflow. Download the ready-to-push ZIP and tag a release to compile the self-contained Windows executable on GitHub runners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNavigateRepo}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-2 text-xs font-medium text-[var(--fb-text)] transition-colors hover:bg-[var(--fb-surface-hover)] cursor-pointer whitespace-nowrap"
          >
            <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" />
            Browse Source{repoSummary ? ` (${repoSummary.fileCount} files)` : ''}
          </button>
          <button
            type="button"
            onClick={onNavigateBuild}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-2 text-xs font-medium text-[var(--fb-text)] transition-colors hover:bg-[var(--fb-surface-hover)] cursor-pointer whitespace-nowrap"
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            GitHub Build Guide
          </button>
        </div>
      </section>

      {/* Interactive Scenario Selector (tests the exact 6-state machine) */}
      <section aria-label="Interactive process state preview" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--fb-text)]">
              Interactive WPF Companion Preview
            </h2>
            <p className="text-xs text-[var(--fb-muted)]">
              Switch process scenarios below to verify the 6-state machine and confirmation-enforced toggle behavior.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--fb-surface)] p-1 border border-[var(--fb-border)]">
            {(
              [
                { id: 'none', label: 'Not Running' },
                { id: 'player', label: 'Live Player' },
                { id: 'studio', label: 'Studio Only' },
                { id: 'studio_connected', label: 'Studio Connected' },
                { id: 'closed', label: 'Closed' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectScenario(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  scenario === opt.id
                    ? 'bg-[var(--fb-accent)] text-white'
                    : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)] hover:bg-[var(--fb-surface-hover)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main 2-Column WPF Mirror */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Connection Panel */}
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Connection</h3>
              <span className="font-mono text-xs text-[var(--fb-muted)] tabular-nums break-all">
                ws://127.0.0.1:{settings.webSocketPort}/freecam
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs text-[var(--fb-muted)]">Roblox Detection Status</p>
                <p
                  data-testid="companion-status"
                  className={`mt-1 flex items-center gap-2 font-display text-base font-semibold tracking-tight ${statusToneClass}`}
                >
                  {status === 'CAMERA CONTROLLER CONNECTED' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : status === 'UNSUPPORTED ENVIRONMENT' ? (
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--fb-muted)]" aria-hidden="true" />
                  )}
                  {status}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-[var(--fb-border)] pt-4">
                <div>
                  <p className="text-xs text-[var(--fb-muted)]">Process</p>
                  <p className="mt-1 font-mono text-xs text-[var(--fb-text)] tabular-nums">
                    {snapshot.isRunning ? `${snapshot.processName} (${snapshot.processId})` : 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--fb-muted)]">Controller</p>
                  <p className="mt-1 text-xs font-medium text-[var(--fb-text)]">
                    {controllerConnected ? 'Connected (v1.0.0)' : 'Disconnected'}
                  </p>
                </div>
              </div>

              <div className="border-t border-[var(--fb-border)] pt-4">
                <p className="text-xs text-[var(--fb-muted)]">Last Connection Event</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--fb-text)]">{lastEvent}</p>
              </div>
            </div>
          </div>

          {/* Freecam Panel */}
          <div className="flex flex-col justify-between rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 space-y-5">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Freecam Control</h3>
                <span className="font-mono text-xs text-[var(--fb-muted)]">
                  Hotkey: {hotkeyDisplay}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-[var(--fb-muted)]">Freecam State</p>
                  <p
                    data-testid="freecam-state"
                    className={`mt-1 font-display text-base font-semibold ${
                      freecamEnabled ? 'text-[var(--fb-accent)]' : 'text-[var(--fb-text)]'
                    }`}
                  >
                    {freecamEnabled
                      ? 'Enabled'
                      : status === 'UNSUPPORTED ENVIRONMENT'
                      ? 'Unconfirmed (Live Client)'
                      : 'Disabled'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--fb-muted)]">Controller Availability</p>
                  <p className="mt-1 text-xs font-medium text-[var(--fb-text)]">
                    {controllerConnected
                      ? 'Available — Baseplate'
                      : status === 'UNSUPPORTED ENVIRONMENT'
                      ? 'Keyboard Relay (Live Player)'
                      : 'Unavailable'}
                  </p>
                </div>
              </div>

              <div className="border-t border-[var(--fb-border)] pt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="preview-speed-slider" className="text-[var(--fb-muted)]">
                    Movement Speed
                  </label>
                  <span className="font-mono text-[var(--fb-text)] tabular-nums">
                    {settings.movementSpeed} studs/s
                  </span>
                </div>
                <input
                  id="preview-speed-slider"
                  type="range"
                  min={4}
                  max={200}
                  step={4}
                  value={settings.movementSpeed}
                  onChange={(e) => onUpdateSpeed(Number(e.target.value))}
                  className="w-full accent-[var(--fb-accent)] cursor-pointer"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--fb-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulateTimeout}
                  onChange={(e) => setSimulateTimeout(e.target.checked)}
                  className="rounded border-[var(--fb-border)] accent-[var(--fb-accent)]"
                />
                Simulate missing controller ACK timeout (verifies no false-positive toggle)
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void handleToggleFreecam()}
                disabled={isToggling}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--fb-accent)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--fb-accent-hover)] disabled:opacity-50 cursor-pointer"
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                {isToggling
                  ? 'Awaiting ACK...'
                  : freecamEnabled
                  ? 'Disable Freecam'
                  : !controllerConnected && status === 'UNSUPPORTED ENVIRONMENT'
                  ? 'Send Shift + P (Relay)'
                  : 'Toggle Freecam'}
              </button>
              <span className="text-xs text-[var(--fb-muted)]">
                Try pressing <kbd className="font-mono text-[var(--fb-text)]">{hotkeyDisplay}</kbd>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Limitation Notice */}
      <section className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] px-5 py-4">
        <p className="text-xs leading-relaxed text-[var(--fb-muted)]">
          <strong className="font-semibold text-[var(--fb-text)]">Platform Boundary:</strong>{' '}
          External Windows processes cannot legitimately control the protected camera in live third-party Roblox games. Freecam Bridge uses Roblox Studio&apos;s documented{' '}
          <code className="font-mono text-[var(--fb-text)]">HttpService:CreateWebStreamClient</code> API for Studio environments only, and performs zero DLL injection, patching, or memory access. Because this web workspace runs on Linux without .NET SDK or authenticated GitHub credentials, download the ZIP or sync to GitHub to run the Windows x64 GitHub Actions build.
        </p>
      </section>

      {/* Protocol Validator + Session Log */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-semibold text-[var(--fb-text)]">
              Bridge Protocol Frame Validator
            </h3>
            <button
              type="button"
              onClick={() => void handleValidatePayload()}
              className="rounded-md border border-[var(--fb-border)] px-3 py-1 text-xs font-medium text-[var(--fb-text)] hover:bg-[var(--fb-surface-hover)] transition-colors cursor-pointer"
            >
              Validate JSON
            </button>
          </div>
          <label htmlFor="protocol-json-input" className="sr-only">
            Bridge protocol JSON payload
          </label>
          <textarea
            id="protocol-json-input"
            value={payloadDraft}
            onChange={(e) => setPayloadDraft(e.target.value)}
            rows={7}
            spellCheck={false}
            className="w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] p-3 font-mono text-xs text-[var(--fb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)]"
          />
          {validationResult && (
            <p
              className={`text-xs font-medium ${
                validationResult.ok
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {validationResult.message}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[var(--fb-text)]">Session Log</h3>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="text-xs text-[var(--fb-muted)] hover:text-[var(--fb-text)] cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="h-[190px] overflow-y-auto rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] p-3 font-mono text-[11.5px] leading-relaxed">
            {logs.length === 0 ? (
              <p className="text-[var(--fb-muted)]">No events logged yet.</p>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className="flex gap-2">
                  <span className="shrink-0 text-[var(--fb-muted)] tabular-nums">[{entry.time}]</span>
                  <span
                    className={`shrink-0 ${
                      entry.level === 'WARN'
                        ? 'text-amber-600 dark:text-amber-400'
                        : entry.level === 'ERROR'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[var(--fb-accent)]'
                    }`}
                  >
                    {entry.level}
                  </span>
                  <span className="text-[var(--fb-text)] break-words">{entry.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
