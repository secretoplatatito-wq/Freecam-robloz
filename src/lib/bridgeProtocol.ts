export const PROTOCOL_VERSION = '1.0';

export type CompanionStatusState =
  | 'ROBLOX NOT DETECTED'
  | 'ROBLOX DETECTED'
  | 'CAMERA CONTROLLER CONNECTED'
  | 'CAMERA CONTROLLER DISCONNECTED'
  | 'ROBLOX CLOSED'
  | 'UNSUPPORTED ENVIRONMENT';

export type RobloxProcessKind = 'none' | 'player' | 'studio';

export type AppTheme = 'CharcoalDark' | 'ObsidianHighContrast' | 'SlateLight';

export interface ProcessSnapshot {
  isRunning: boolean;
  kind: RobloxProcessKind;
  processId: number;
  processName: string;
}

export interface BridgeMessage {
  protocol: string;
  type:
    | 'controller_hello'
    | 'bridge_welcome'
    | 'set_freecam'
    | 'configure'
    | 'controller_ack'
    | 'controller_state'
    | 'ping'
    | 'pong';
  requestId?: string;
  timestampUtc: string;
  enabled?: boolean;
  speed?: number;
  sensitivity?: number;
  hotkey?: string;
  environment?: string;
  placeName?: string;
  controllerVersion?: string;
  ok?: boolean;
  error?: string;
}

export interface CompanionSettings {
  startMinimized: boolean;
  launchWithWindows: boolean;
  notificationsEnabled: boolean;
  toggleHotkey: string;
  requireCtrlModifier: boolean;
  requireShiftModifier: boolean;
  requireAltModifier: boolean;
  movementSpeed: number;
  lookSensitivity: number;
  webSocketPort: number;
  theme: AppTheme;
  repositoryUrl: string;
}

export const ALLOWED_HOTKEYS = [
  'P',
  'O',
  'K',
  'L',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'Insert',
  'Home',
  'End',
] as const;

export const DEFAULT_SETTINGS: CompanionSettings = {
  startMinimized: false,
  launchWithWindows: false,
  notificationsEnabled: true,
  toggleHotkey: 'P',
  requireCtrlModifier: false,
  requireShiftModifier: false,
  requireAltModifier: false,
  movementSpeed: 32,
  lookSensitivity: 0.25,
  webSocketPort: 28475,
  theme: 'CharcoalDark',
  repositoryUrl: 'https://github.com/your-org/Freecam-Bridge',
};

export function resolveCompanionStatus(
  wasPreviouslyRunning: boolean,
  process: ProcessSnapshot,
  controllerConnected: boolean
): CompanionStatusState {
  if (controllerConnected) {
    return 'CAMERA CONTROLLER CONNECTED';
  }
  if (!process.isRunning) {
    return wasPreviouslyRunning ? 'ROBLOX CLOSED' : 'ROBLOX NOT DETECTED';
  }
  if (process.kind === 'player') {
    return 'UNSUPPORTED ENVIRONMENT';
  }
  return 'ROBLOX DETECTED';
}

export function sanitizeSettings(input: Partial<CompanionSettings>): CompanionSettings {
  const rawHotkey = (input.toggleHotkey ?? DEFAULT_SETTINGS.toggleHotkey).trim();
  const matchedHotkey = ALLOWED_HOTKEYS.find(
    (h) => h.toUpperCase() === rawHotkey.toUpperCase()
  );

  const speed =
    typeof input.movementSpeed === 'number' && Number.isFinite(input.movementSpeed)
      ? Math.round(Math.min(200, Math.max(4, input.movementSpeed)) * 10) / 10
      : DEFAULT_SETTINGS.movementSpeed;

  const sensitivity =
    typeof input.lookSensitivity === 'number' && Number.isFinite(input.lookSensitivity)
      ? Math.round(Math.min(1.5, Math.max(0.05, input.lookSensitivity)) * 100) / 100
      : DEFAULT_SETTINGS.lookSensitivity;

  const port =
    typeof input.webSocketPort === 'number' &&
    Number.isInteger(input.webSocketPort) &&
    input.webSocketPort >= 1024 &&
    input.webSocketPort <= 65535
      ? input.webSocketPort
      : DEFAULT_SETTINGS.webSocketPort;

  const theme: AppTheme =
    input.theme === 'CharcoalDark' ||
    input.theme === 'ObsidianHighContrast' ||
    input.theme === 'SlateLight'
      ? input.theme
      : DEFAULT_SETTINGS.theme;

  return {
    startMinimized: Boolean(input.startMinimized),
    launchWithWindows: Boolean(input.launchWithWindows),
    notificationsEnabled:
      typeof input.notificationsEnabled === 'boolean'
        ? input.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
    toggleHotkey: matchedHotkey ?? DEFAULT_SETTINGS.toggleHotkey,
    requireCtrlModifier: Boolean(input.requireCtrlModifier),
    requireShiftModifier: Boolean(input.requireShiftModifier),
    requireAltModifier: Boolean(input.requireAltModifier),
    movementSpeed: speed,
    lookSensitivity: sensitivity,
    webSocketPort: port,
    theme,
    repositoryUrl:
      typeof input.repositoryUrl === 'string' && input.repositoryUrl.trim().length > 0
        ? input.repositoryUrl.trim()
        : DEFAULT_SETTINGS.repositoryUrl,
  };
}

export function formatHotkey(settings: Pick<
  CompanionSettings,
  'requireCtrlModifier' | 'requireShiftModifier' | 'requireAltModifier' | 'toggleHotkey'
>): string {
  const parts: string[] = [];
  if (settings.requireCtrlModifier) parts.push('Ctrl');
  if (settings.requireShiftModifier) parts.push('Shift');
  if (settings.requireAltModifier) parts.push('Alt');
  parts.push(settings.toggleHotkey);
  return parts.join(' + ');
}

export function validateBridgeMessage(raw: string): {
  ok: boolean;
  message?: BridgeMessage;
  error?: string;
} {
  if (!raw || !raw.trim()) {
    return { ok: false, error: 'Empty message payload.' };
  }
  if (raw.length > 16_384) {
    return { ok: false, error: 'Message payload exceeds 16KB limit.' };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<BridgeMessage>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string' || !parsed.type) {
      return { ok: false, error: "Missing required 'type' field." };
    }
    if (parsed.protocol !== PROTOCOL_VERSION) {
      return {
        ok: false,
        error: `Unsupported protocol version '${String(parsed.protocol)}'. Expected '${PROTOCOL_VERSION}'.`,
      };
    }
    return { ok: true, message: parsed as BridgeMessage };
  } catch (err) {
    return {
      ok: false,
      error: `Malformed JSON: ${err instanceof Error ? err.message : 'parse error'}`,
    };
  }
}

export function evaluateFreecamToggle(
  controllerConnected: boolean,
  currentlyEnabled: boolean,
  ack: { received: boolean; ok?: boolean; enabled?: boolean; error?: string }
): { success: boolean; nextEnabled: boolean; reason: string } {
  if (!controllerConnected) {
    return {
      success: false,
      nextEnabled: false,
      reason: 'Cannot toggle freecam: no compatible camera controller is connected.',
    };
  }
  if (!ack.received) {
    return {
      success: false,
      nextEnabled: currentlyEnabled,
      reason: 'No confirmation received from the controller before timeout. State unchanged.',
    };
  }
  if (!ack.ok) {
    return {
      success: false,
      nextEnabled: currentlyEnabled,
      reason: `Controller rejected freecam change: ${ack.error ?? 'unknown error'}.`,
    };
  }
  const nextEnabled = typeof ack.enabled === 'boolean' ? ack.enabled : !currentlyEnabled;
  return {
    success: true,
    nextEnabled,
    reason: nextEnabled
      ? 'Freecam enabled (confirmed by controller).'
      : 'Freecam disabled and original camera restored (confirmed by controller).',
  };
}
