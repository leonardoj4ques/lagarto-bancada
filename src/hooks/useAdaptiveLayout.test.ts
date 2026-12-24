import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyViewport, resolveEffectiveDensity } from './useAdaptiveLayout';

test('classifyViewport distinguishes compact phones, phones, tablets, and desktops', () => {
  assert.equal(classifyViewport(320), 'compact-mobile');
  assert.equal(classifyViewport(359), 'compact-mobile');
  assert.equal(classifyViewport(390), 'mobile');
  assert.equal(classifyViewport(767), 'mobile');
  assert.equal(classifyViewport(768), 'tablet');
  assert.equal(classifyViewport(1023), 'tablet');
  assert.equal(classifyViewport(1024), 'desktop');
  assert.equal(classifyViewport(1440), 'desktop');
});

test('resolveEffectiveDensity respects explicit overrides and adapts automatically by screen', () => {
  assert.equal(
    resolveEffectiveDensity('compact', { width: 1440, height: 900, orientation: 'landscape' }),
    'compact'
  );
  assert.equal(
    resolveEffectiveDensity('comfortable', { width: 320, height: 568, orientation: 'portrait' }),
    'comfortable'
  );
  // Auto: narrow phone -> compact
  assert.equal(
    resolveEffectiveDensity('auto', { width: 375, height: 667, orientation: 'portrait' }),
    'compact'
  );
  // Auto: standard iPhone portrait (390x844) -> comfortable
  assert.equal(
    resolveEffectiveDensity('auto', { width: 390, height: 844, orientation: 'portrait' }),
    'comfortable'
  );
  // Auto: iPhone rotated to short landscape (844x390) -> compact
  assert.equal(
    resolveEffectiveDensity('auto', { width: 844, height: 390, orientation: 'landscape' }),
    'compact'
  );
  // Auto: iPad landscape (1180x820) -> comfortable
  assert.equal(
    resolveEffectiveDensity('auto', { width: 1180, height: 820, orientation: 'landscape' }),
    'comfortable'
  );
});
