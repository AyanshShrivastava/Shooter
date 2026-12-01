import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRelativeDamageAngle,
  stepDirectionalDamageIndicators,
  toDirectionalDamageHudItems,
  upsertDirectionalDamageIndicator,
  DirectionalDamageState,
} from './damageIndicators';

test('computeRelativeDamageAngle maps front, right, behind, and rotated yaw accurately', () => {
  // Victim facing -Z (yaw = 0)
  assert.ok(Math.abs(computeRelativeDamageAngle(0, -10, 0, 0, 0)) < 1e-6);
  assert.ok(Math.abs(computeRelativeDamageAngle(10, 0, 0, 0, 0) - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(computeRelativeDamageAngle(-10, 0, 0, 0, 0) + Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(Math.abs(computeRelativeDamageAngle(0, 10, 0, 0, 0)) - Math.PI) < 1e-6);

  // Victim turned right by 90deg (yaw = -PI/2, looking toward +X): attacker at +X should be ahead (0)
  assert.ok(Math.abs(computeRelativeDamageAngle(10, 0, 0, 0, -Math.PI / 2)) < 1e-6);
});

test('upsertDirectionalDamageIndicator merges nearby hits, caps count, and decays cleanly', () => {
  let list: DirectionalDamageState[] = [];
  let nextId = 1;

  ({ nextList: list, usedId: nextId } = upsertDirectionalDamageIndicator(list, nextId, 0.5, 22));
  ({ nextList: list, usedId: nextId } = upsertDirectionalDamageIndicator(list, nextId, 0.65, 18));
  assert.equal(list.length, 1);
  assert.equal(list[0].damage, 40);

  ({ nextList: list, usedId: nextId } = upsertDirectionalDamageIndicator(list, nextId, -1.6, 25));
  assert.equal(list.length, 2);

  const decayed = stepDirectionalDamageIndicators(list, 0.7);
  assert.equal(decayed.length, 2);
  const hud = toDirectionalDamageHudItems(decayed);
  assert.ok(hud[0].intensity > 0 && hud[0].intensity < 1);

  const expired = stepDirectionalDamageIndicators(decayed, 1.0);
  assert.equal(expired.length, 0);
});
