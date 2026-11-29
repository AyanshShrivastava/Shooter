import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createUrbanDustSimulation,
  evaluateUrbanWeatherCycle,
  stepUrbanDustSimulation,
  wrapBoulevardCoord,
} from './atmosphericParticles';

test('wrapBoulevardCoord wraps coordinates seamlessly inside bounds', () => {
  assert.equal(wrapBoulevardCoord(10, -40, 40), 10);
  assert.equal(wrapBoulevardCoord(45, -40, 40), -35);
  assert.equal(wrapBoulevardCoord(-45, -40, 40), 35);
});

test('evaluateUrbanWeatherCycle produces smooth dynamic weather states without extreme glare or NaN', () => {
  let minMist = Infinity;
  let maxMist = -Infinity;
  let minDrizzle = Infinity;
  let maxDrizzle = -Infinity;

  for (let t = 0; t <= 42; t += 1) {
    const w = evaluateUrbanWeatherCycle(t);
    assert.ok(Number.isFinite(w.windX) && Number.isFinite(w.windZ));
    assert.ok(w.mistOpacity >= 0.05 && w.mistOpacity <= 0.24);
    assert.ok(w.drizzleIntensity >= 0 && w.drizzleIntensity <= 1);
    assert.ok(w.dustGlow >= 0.5 && w.dustGlow <= 1);
    assert.ok(w.fogDensityMultiplier >= 0.9 && w.fogDensityMultiplier <= 1.35);

    minMist = Math.min(minMist, w.mistOpacity);
    maxMist = Math.max(maxMist, w.mistOpacity);
    minDrizzle = Math.min(minDrizzle, w.drizzleIntensity);
    maxDrizzle = Math.max(maxDrizzle, w.drizzleIntensity);
  }

  assert.ok(maxMist > minMist + 0.05, 'mist opacity should dynamically modulate over the cycle');
  assert.ok(minDrizzle < 0.05 && maxDrizzle > 0.45, 'weather cycle should alternate between clear breeze and light drizzle');
});

test('stepUrbanDustSimulation advances dust, wisps, drizzle, and mist within arena bounds', () => {
  const sim = createUrbanDustSimulation(42);
  const initialDustX = sim.dustPos[0];
  const initialWispX = sim.wispPos[0];

  // Step during passing shower window (around t = 9s where drizzleIntensity > 0)
  let weather = evaluateUrbanWeatherCycle(9);
  for (let i = 0; i < 20; i++) {
    weather = stepUrbanDustSimulation(sim, 0.05, 9 + i * 0.05);
  }

  assert.ok(weather.drizzleIntensity > 0.1, 'drizzle should be active during passing shower phase');
  assert.notEqual(sim.dustPos[0], initialDustX, 'dust particles should drift over time');
  assert.notEqual(sim.wispPos[0], initialWispX, 'street wisps should move with urban wind');

  const bound = sim.halfExtent * 1.06;
  for (let i = 0; i < sim.dustCount; i++) {
    const x = sim.dustPos[i * 3];
    const y = sim.dustPos[i * 3 + 1];
    const z = sim.dustPos[i * 3 + 2];
    assert.ok(x >= -bound && x < bound, `dust X out of bounds: ${x}`);
    assert.ok(y >= 0.5 && y < 15.8, `dust Y out of bounds: ${y}`);
    assert.ok(z >= -bound && z < bound, `dust Z out of bounds: ${z}`);
  }
});
