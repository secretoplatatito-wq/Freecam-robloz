import { useState } from 'react';
import {
  ALLOWED_HOTKEYS,
  type AppTheme,
  type CompanionSettings,
  DEFAULT_SETTINGS,
  formatHotkey,
  sanitizeSettings,
} from '../lib/bridgeProtocol';

interface SettingsViewProps {
  settings: CompanionSettings;
  onSave: (next: CompanionSettings) => void;
}

export function SettingsView({ settings, onSave }: SettingsViewProps) {
  const [draft, setDraft] = useState<CompanionSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeSettings(draft);
    setDraft(clean);
    onSave(clean);
    setSavedNotice('Settings saved locally in browser storage.');
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleReset = () => {
    setDraft(DEFAULT_SETTINGS);
    onSave(DEFAULT_SETTINGS);
    setSavedNotice('Settings reset to defaults.');
    setTimeout(() => setSavedNotice(null), 2600);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--fb-border)] pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--fb-text)]">
          Companion Settings
        </h1>
        <p className="mt-1 text-xs text-[var(--fb-muted)]">
          Mirrors <code className="font-mono text-[var(--fb-text)]">%AppData%\FreecamBridge\settings.json</code> in the WPF Windows application. Changes persist in your browser preview.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 space-y-6"
      >
        <div className="space-y-3">
          <h2 className="text-xs font-semibold text-[var(--fb-muted)]">Startup &amp; Notifications</h2>

          <label className="flex items-center gap-3 text-sm text-[var(--fb-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.startMinimized}
              onChange={(e) => setDraft({ ...draft, startMinimized: e.target.checked })}
              className="h-4 w-4 accent-[var(--fb-accent)]"
            />
            Start minimized
          </label>

          <label className="flex items-center gap-3 text-sm text-[var(--fb-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.launchWithWindows}
              onChange={(e) => setDraft({ ...draft, launchWithWindows: e.target.checked })}
              className="h-4 w-4 accent-[var(--fb-accent)]"
            />
            Launch with Windows (HKCU Run key in desktop exe)
          </label>

          <label className="flex items-center gap-3 text-sm text-[var(--fb-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.notificationsEnabled}
              onChange={(e) => setDraft({ ...draft, notificationsEnabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--fb-accent)]"
            />
            Show status notifications
          </label>
        </div>

        <div className="border-t border-[var(--fb-border)] pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[var(--fb-muted)]">Keyboard Shortcut</h2>
            <span className="font-mono text-xs text-[var(--fb-accent)]">
              Active: {formatHotkey(draft)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label htmlFor="hotkey-select" className="sr-only">
              Toggle hotkey
            </label>
            <select
              id="hotkey-select"
              value={draft.toggleHotkey}
              onChange={(e) => setDraft({ ...draft, toggleHotkey: e.target.value })}
              className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] px-3 py-2 font-mono text-xs text-[var(--fb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)]"
            >
              {ALLOWED_HOTKEYS.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-xs text-[var(--fb-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireCtrlModifier}
                onChange={(e) => setDraft({ ...draft, requireCtrlModifier: e.target.checked })}
                className="accent-[var(--fb-accent)]"
              />
              Ctrl
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--fb-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireShiftModifier}
                onChange={(e) => setDraft({ ...draft, requireShiftModifier: e.target.checked })}
                className="accent-[var(--fb-accent)]"
              />
              Shift
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--fb-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireAltModifier}
                onChange={(e) => setDraft({ ...draft, requireAltModifier: e.target.checked })}
                className="accent-[var(--fb-accent)]"
              />
              Alt
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 border-t border-[var(--fb-border)] pt-5 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="settings-speed" className="text-[var(--fb-muted)]">
                Movement Speed
              </label>
              <span className="font-mono text-[var(--fb-text)] tabular-nums">
                {draft.movementSpeed} studs/s
              </span>
            </div>
            <input
              id="settings-speed"
              type="range"
              min={4}
              max={200}
              step={4}
              value={draft.movementSpeed}
              onChange={(e) => setDraft({ ...draft, movementSpeed: Number(e.target.value) })}
              className="w-full accent-[var(--fb-accent)] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="settings-sensitivity" className="text-[var(--fb-muted)]">
                Look Sensitivity
              </label>
              <span className="font-mono text-[var(--fb-text)] tabular-nums">
                {draft.lookSensitivity.toFixed(2)}
              </span>
            </div>
            <input
              id="settings-sensitivity"
              type="range"
              min={0.05}
              max={1.5}
              step={0.05}
              value={draft.lookSensitivity}
              onChange={(e) => setDraft({ ...draft, lookSensitivity: Number(e.target.value) })}
              className="w-full accent-[var(--fb-accent)] cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 border-t border-[var(--fb-border)] pt-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="settings-theme" className="block text-xs font-medium text-[var(--fb-muted)]">
              Theme
            </label>
            <select
              id="settings-theme"
              value={draft.theme}
              onChange={(e) => setDraft({ ...draft, theme: e.target.value as AppTheme })}
              className="w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] px-3 py-2 text-xs text-[var(--fb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)]"
            >
              <option value="CharcoalDark">Charcoal Dark</option>
              <option value="ObsidianHighContrast">Obsidian High Contrast</option>
              <option value="SlateLight">Slate Light</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-port" className="block text-xs font-medium text-[var(--fb-muted)]">
              Loopback WebSocket Port
            </label>
            <input
              id="settings-port"
              type="number"
              min={1024}
              max={65535}
              value={draft.webSocketPort}
              onChange={(e) => setDraft({ ...draft, webSocketPort: Number(e.target.value) })}
              className="w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-canvas)] px-3 py-2 font-mono text-xs text-[var(--fb-text)] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-accent)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="rounded-lg bg-[var(--fb-accent)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--fb-accent-hover)] cursor-pointer"
          >
            Save Settings
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-[var(--fb-border)] px-4 py-2 text-xs font-medium text-[var(--fb-text)] transition-colors hover:bg-[var(--fb-surface-hover)] cursor-pointer"
          >
            Reset Defaults
          </button>
          {savedNotice && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400">{savedNotice}</span>
          )}
        </div>
      </form>

      <aside className="space-y-4">
        <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5 space-y-3">
          <h2 className="text-xs font-semibold text-[var(--fb-text)]">
            Roblox Studio Freecam Controls
          </h2>
          <dl className="divide-y divide-[var(--fb-border)] text-xs">
            {[
              [formatHotkey(draft), 'Toggle freecam'],
              ['W / S', 'Move forward / backward'],
              ['A / D', 'Strafe left / right'],
              ['Space / Left Ctrl', 'Move upward / downward'],
              ['Left Shift', 'Speed boost (2.75x)'],
              ['Right Mouse (hold)', 'Smooth look rotation'],
              ['Escape', 'Exit & restore original camera'],
            ].map(([key, action]) => (
              <div key={action} className="flex items-center justify-between gap-4 py-2">
                <dt className="font-mono text-[11.5px] text-[var(--fb-accent)] whitespace-nowrap">
                  {key}
                </dt>
                <dd className="text-[var(--fb-muted)] text-right">{action}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5 space-y-2 text-xs text-[var(--fb-muted)] leading-relaxed">
          <h2 className="font-semibold text-[var(--fb-text)]">Storage &amp; Recovery</h2>
          <p>
            Desktop builds write settings atomically to{' '}
            <code className="font-mono text-[var(--fb-text)]">%AppData%\FreecamBridge\settings.json</code>{' '}
            and daily logs to{' '}
            <code className="font-mono text-[var(--fb-text)]">%AppData%\FreecamBridge\logs\</code>.
          </p>
          <p>
            Corrupted JSON files are automatically backed up with a{' '}
            <code className="font-mono text-[var(--fb-text)]">.corrupt-*.bak</code> suffix and replaced with safe defaults on launch.
          </p>
        </div>
      </aside>
      </div>
    </div>
  );
}
