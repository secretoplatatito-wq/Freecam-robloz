import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  evaluateFreecamToggle,
  formatHotkey,
  PROTOCOL_VERSION,
  resolveCompanionStatus,
  sanitizeSettings,
  validateBridgeMessage,
} from './bridgeProtocol';

test('resolveCompanionStatus distinguishes all six companion states', () => {
  assert.equal(
    resolveCompanionStatus(false, { isRunning: false, kind: 'none', processId: 0, processName: '' }, false),
    'ROBLOX NOT DETECTED'
  );
  assert.equal(
    resolveCompanionStatus(true, { isRunning: false, kind: 'none', processId: 0, processName: '' }, false),
    'ROBLOX CLOSED'
  );
  assert.equal(
    resolveCompanionStatus(false, { isRunning: true, kind: 'player', processId: 4001, processName: 'RobloxPlayerBeta' }, false),
    'UNSUPPORTED ENVIRONMENT'
  );
  assert.equal(
    resolveCompanionStatus(false, { isRunning: true, kind: 'studio', processId: 5002, processName: 'RobloxStudioBeta' }, false),
    'ROBLOX DETECTED'
  );
  assert.equal(
    resolveCompanionStatus(true, { isRunning: true, kind: 'studio', processId: 5002, processName: 'RobloxStudioBeta' }, true),
    'CAMERA CONTROLLER CONNECTED'
  );
});

test('sanitizeSettings clamps out-of-range numeric fields and invalid hotkeys', () => {
  const sanitized = sanitizeSettings({
    toggleHotkey: 'NOT_A_KEY',
    movementSpeed: 9999,
    lookSensitivity: -2,
    webSocketPort: 80,
    theme: 'CharcoalDark',
  });
  assert.equal(sanitized.toggleHotkey, DEFAULT_SETTINGS.toggleHotkey);
  assert.equal(sanitized.movementSpeed, 200);
  assert.equal(sanitized.lookSensitivity, 0.05);
  assert.equal(sanitized.webSocketPort, DEFAULT_SETTINGS.webSocketPort);
});

test('formatHotkey combines active modifiers cleanly', () => {
  assert.equal(
    formatHotkey({
      requireCtrlModifier: true,
      requireShiftModifier: true,
      requireAltModifier: false,
      toggleHotkey: 'F8',
    }),
    'Ctrl + Shift + F8'
  );
});

test('validateBridgeMessage validates protocol version and required type', () => {
  const valid = JSON.stringify({
    protocol: PROTOCOL_VERSION,
    type: 'controller_ack',
    requestId: 'req-1',
    enabled: true,
    ok: true,
    timestampUtc: '2026-12-26T00:00:00Z',
  });
  assert.equal(validateBridgeMessage(valid).ok, true);
  assert.equal(validateBridgeMessage('').ok, false);
  assert.equal(validateBridgeMessage('{bad').ok, false);
  assert.equal(validateBridgeMessage(JSON.stringify({ protocol: '9.9', type: 'controller_hello' })).ok, false);
  assert.equal(validateBridgeMessage(JSON.stringify({ protocol: PROTOCOL_VERSION })).ok, false);
});

test('evaluateFreecamToggle refuses state change without positive controller ACK', () => {
  const disconnected = evaluateFreecamToggle(false, false, { received: true, ok: true, enabled: true });
  assert.equal(disconnected.success, false);
  assert.equal(disconnected.nextEnabled, false);

  const timeout = evaluateFreecamToggle(true, false, { received: false });
  assert.equal(timeout.success, false);
  assert.equal(timeout.nextEnabled, false);

  const rejected = evaluateFreecamToggle(true, true, { received: true, ok: false, error: 'camera nil' });
  assert.equal(rejected.success, false);
  assert.equal(rejected.nextEnabled, true);

  const confirmed = evaluateFreecamToggle(true, false, { received: true, ok: true, enabled: true });
  assert.equal(confirmed.success, true);
  assert.equal(confirmed.nextEnabled, true);
});
