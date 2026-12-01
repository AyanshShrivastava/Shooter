export interface DirectionalDamageState {
  id: number;
  angle: number;
  damage: number;
  life: number;
  maxLife: number;
}

export interface DirectionalDamageHudItem {
  id: number;
  angle: number;
  intensity: number;
  damage: number;
}

export interface FloatingDamageHudItem {
  id: number;
  xPct: number;
  yPct: number;
  amount: number;
  kind: 'hit' | 'crit' | 'kill';
  opacity: number;
  scale: number;
}

export interface TargetHealthHudItem {
  name: string;
  hp: number;
  maxHp: number;
  xPct: number;
  yPct: number;
  opacity: number;
}

export function normalizeAngleRadians(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes clockwise angle around the crosshair (0 = straight ahead, +PI/2 = right,
 * PI/-PI = behind, -PI/2 = left) given victim position/yaw and attacker world position.
 */
export function computeRelativeDamageAngle(
  attackerX: number,
  attackerZ: number,
  victimX: number,
  victimZ: number,
  victimYaw: number,
): number {
  const dx = attackerX - victimX;
  const dz = attackerZ - victimZ;
  if (dx * dx + dz * dz < 1e-6) return Math.PI;
  const worldAngle = Math.atan2(dx, -dz);
  return normalizeAngleRadians(worldAngle + victimYaw);
}

export function upsertDirectionalDamageIndicator(
  list: DirectionalDamageState[],
  nextId: number,
  angle: number,
  damage: number,
  maxLife = 1.35,
  maxCount = 5,
): { nextList: DirectionalDamageState[]; usedId: number } {
  const norm = normalizeAngleRadians(angle);
  const safeDamage = Math.max(1, Math.round(damage));
  const out = list.map((item) => ({ ...item }));

  for (let i = 0; i < out.length; i++) {
    const diff = Math.abs(normalizeAngleRadians(out[i].angle - norm));
    if (diff < 0.45) {
      out[i].angle = norm;
      out[i].damage += safeDamage;
      out[i].life = maxLife;
      out[i].maxLife = maxLife;
      return { nextList: out, usedId: nextId };
    }
  }

  out.push({
    id: nextId,
    angle: norm,
    damage: safeDamage,
    life: maxLife,
    maxLife,
  });

  if (out.length > maxCount) {
    out.sort((a, b) => b.life - a.life);
    out.length = maxCount;
  }

  return { nextList: out, usedId: nextId + 1 };
}

export function stepDirectionalDamageIndicators(
  list: DirectionalDamageState[],
  dt: number,
): DirectionalDamageState[] {
  if (list.length === 0) return list;
  const next: DirectionalDamageState[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const life = item.life - dt;
    if (life > 0) {
      next.push({ ...item, life });
    }
  }
  return next;
}

export function toDirectionalDamageHudItems(
  list: DirectionalDamageState[],
): DirectionalDamageHudItem[] {
  return list.map((item) => ({
    id: item.id,
    angle: item.angle,
    intensity: Math.max(0, Math.min(1, item.life / Math.max(0.01, item.maxLife))),
    damage: item.damage,
  }));
}
