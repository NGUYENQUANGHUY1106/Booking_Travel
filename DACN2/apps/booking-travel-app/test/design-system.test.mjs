import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OWNER_WORKSPACE_NAV, ownerWorkspaceArea } from '../src/features/hotel-owner/navigation/workspace-navigation.ts';
import { chart, color, focus, interaction, risk, semantic, space, touchTarget } from '../src/theme/index.ts';

function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function expectContrast(foreground, background, minimum) {
  const levels = [luminance(foreground), luminance(background)].sort((a, b) => a - b);
  const contrast = (levels[1] + 0.05) / (levels[0] + 0.05);
  assert.ok(contrast >= minimum, `${foreground} on ${background}: ${contrast.toFixed(2)} < ${minimum}`);
}

test('text, actions and selected states meet normal text contrast', () => {
  for (const background of [color.surface, color.background, color.surfaceElevated, color.surfaceSubtle]) {
    for (const foreground of [color.foreground, color.muted, color.accentText, color.primary]) {
      expectContrast(foreground, background, 4.5);
    }
  }
  for (const background of [color.primary, color.primaryHover, color.primaryPressed]) {
    expectContrast(color.primaryForeground, background, 4.5);
  }
  expectContrast(color.secondaryForeground, color.secondary, 4.5);
  expectContrast(color.accentForeground, color.accent, 4.5);
  expectContrast(interaction.selected.foreground, interaction.selected.background, 4.5);
  expectContrast(interaction.disabled.foreground, interaction.disabled.background, 4.5);
});

test('semantic, risk and chart colors have usable contrast with their labels', () => {
  for (const tone of [...Object.values(semantic), ...Object.values(risk)]) {
    expectContrast(tone.text, tone.surface, 4.5);
    expectContrast(tone.foreground, tone.solid, 4.5);
  }
  for (const series of chart.series) {
    expectContrast(color.surface, series, 4.5);
  }
  expectContrast(chart.comparison, color.surface, 3);
});

test('focus rings and control borders remain visible against their surfaces', () => {
  for (const background of [color.surface, color.background, color.surfaceSubtle]) {
    expectContrast(focus.ring, background, 3);
    expectContrast(color.borderControl, background, 3);
  }
  expectContrast(focus.inverse, color.primary, 3);
});

test('spacing follows the 4-unit grid and controls retain adequate target sizes', () => {
  assert.ok(Object.values(space).every((value) => value % 4 === 0));
  assert.ok(touchTarget.standard >= 44);
  assert.ok(touchTarget.compact >= 24);
});

test('Partner mobile tabs and desktop workspace register the same five destinations', () => {
  assert.deepEqual(OWNER_WORKSPACE_NAV.map(({ screen, href }) => [screen, href]), [
    ['index', '/hotel-owner'],
    ['hotels', '/hotel-owner/hotels'],
    ['bookings', '/hotel-owner/bookings'],
    ['messages', '/hotel-owner/messages'],
    ['profile', '/hotel-owner/profile'],
  ]);
  for (const item of OWNER_WORKSPACE_NAV) {
    assert.equal(ownerWorkspaceArea(item.href), item.id);
  }
});

test('Partner deep links keep the related workspace area active', () => {
  for (const [route, area] of [
    ['booking-detail', 'booking'],
    ['guest-detail', 'booking'],
    ['qr-checkin', 'booking'],
    ['room-edit', 'hotel'],
    ['pricing-ai-confirm', 'hotel'],
    ['promotion-edit', 'hotel'],
    ['chat-detail', 'message'],
    ['forecast', 'dashboard'],
    ['verification-status', 'account'],
  ]) {
    assert.equal(ownerWorkspaceArea('/hotel-owner/screen/' + route), area);
  }
  assert.equal(ownerWorkspaceArea('/hotel-owner/notification-preferences'), 'account');
});
