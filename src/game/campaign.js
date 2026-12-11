import { rand } from '../core/math.js';

// The levels come from Angle Hunt (angle-game.vercel.app): its hand-made levels, and two more built the same way
// for complementary and supplementary angles, which the lesson teaches first (the Warden asks "mastery" questions
// built the same way). Every level is one target: a known angle, a rule and four
// answers (the right one plus Angle Hunt's traps: the known angle itself, 180°, 360° − answer,
// ±20°, double the known angle). Every wrong answer is at least MISS° from the right one: the raider
// is about 8–10° wide as seen from the cannon, so a wrong shot always visibly misses it.
//   complement     complementary angles: the two parts of a right angle add up to 90°   (? = 90 − known)
//   supplementary  supplementary angles add up to 180° (shown on a straight line)       (? = 180 − known)
//   linear         a linear pair: the two angles on a straight line add up to 180°      (? = 180 − known)
//   opposite       vertically opposite angles are equal                                (? = known)
const HUNT = [
  { known: 76, rule: 'linear', options: [76, 104, 124, 80] },
  { known: 68, rule: 'opposite', options: [68, 112, 136, 180] },
  { known: 118, rule: 'linear', options: [62, 118, 180, 242] },
  { known: 43, rule: 'linear', options: [43, 137, 180, 223] },
  { known: 113, rule: 'opposite', options: [67, 113, 180, 226] },
  { known: 152, rule: 'linear', options: [28, 152, 180, 332] },
  { known: 47, rule: 'opposite', options: [47, 94, 133, 180] },
  { known: 101, rule: 'linear', options: [79, 101, 180, 281] },
  { known: 34, rule: 'complement', options: [34, 56, 76, 146] },      // traps: the known angle, 180° − known, ±20°
  { known: 58, rule: 'supplementary', options: [32, 58, 122, 180] },  // traps: 90° − known, the known angle, 180°
];
export const RULE_NAMES = { complement: 'Complementary angles', supplementary: 'Supplementary angles', linear: 'Linear pair', opposite: 'Vertically opposite angles' };
const RULES = ['complement', 'supplementary', 'linear', 'opposite'];
const MISS = 16;   // degrees: the smallest gap between a wrong answer and the right one

function shuffle(list, r) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Angle Hunt's mastery generator: a random rule of the four, a known angle of 25–155° (never right at 90°;
// for complementary angles 20–70°, never near 45°, where x would be the same size) and the same kinds of trap answers
export function masteryLevel(r = Math.random) {
  const rule = RULES[Math.floor(r() * RULES.length)];
  let known;
  if (rule === 'complement') {
    known = 20 + Math.floor(r() * 51);
    if (Math.abs(known - 45) < 8) known += 12;
  } else {
    known = 25 + Math.floor(r() * 131);
    if (Math.abs(known - 90) < 3) known += 7;
  }
  const ans = answerOf({ rule, known });
  const traps = (rule === 'complement' ? [known, 180 - known, 90, 90 + ans, ans + 20, ans - 20]
    : [known, 180 - known, 180, 360 - ans, ans + 20, ans - 20, known * 2, 90 - known])
    .filter((p) => p > 0 && p < 360 && Math.abs(p - ans) >= MISS);
  const set = [ans];
  for (const p of shuffle(traps, r)) {
    if (set.length >= 4) break;
    if (set.every((f) => Math.abs(f - p) >= 4)) set.push(p);
  }
  for (let h = ans + 20; set.length < 4; h += 17) if (h < 360 && set.every((p) => Math.abs(p - h) >= 4) && Math.abs(h - ans) >= MISS) set.push(h);
  return { known, rule, options: shuffle(set, r) };
}

// the answer of a level: the angle the cannon must turn from its line onto the target
export const answerOf = (lv) => (lv.rule === 'opposite' ? lv.known : lv.rule === 'complement' ? 90 - lv.known : 180 - lv.known);

// The run: 4 levels in two sectors of two (complementary and supplementary angles, as the lesson starts, then
// opposite angles), then the Warden, whose questions mix all four rules (the linear pair is asked there): 9 angle questions in all (one per level, five for the Warden). A long journey through the
// asteroid belt to a gate comes before every level; each sector ends with a meteor field.
//   hunt: which Angle Hunt level   kind: which drone   journey: seconds of flying to the gate
const PLAN = [
  { hunt: 8, group: 0, kind: 0, skill: 0, journey: 28 },   // 34° in a right angle  (x = 56°)
  { hunt: 9, group: 0, kind: 0, skill: 0, journey: 30 },   // 58° supplementary     (x = 122°)
  { hunt: 1, group: 1, kind: 1, skill: 1, journey: 30 },   // 68° opposite       (x = 68°)
  { hunt: 4, group: 1, kind: 2, skill: 2, journey: 32 },   // 113° opposite      (x = 113°)
];
export const BOSS_QUESTIONS = 5;   // the Warden: one per turret (four), then one for the core
function buildLevels() {
  const levels = PLAN.map((p, i) => ({
    ...HUNT[p.hunt],
    label: `L${i + 1}`,
    title: `LEVEL ${i + 1}`,
    name: RULE_NAMES[HUNT[p.hunt].rule],
    group: p.group,
    groupEnd: i % 2 === 1,
    kind: p.kind,
    skill: p.skill,
    meteors: [16, 20][p.group],
    journey: p.journey,
  }));
  levels.push({ label: 'BOSS', title: 'FINAL', name: 'The Warden', boss: true, group: 3, groupEnd: true, kind: 0, skill: 4, meteors: 0, journey: 25 });
  return levels;
}

// Phase timings / speeds
const PHASES = {
  journey: { view: 'chase', speed: 125, steer: true },    // fly it: steer, shoot rocks and junk, reach the portal
  contact: { view: 'top', speed: 16, steer: false },
  battle: { view: 'top', speed: 16, steer: false },
  won: { view: 'top', speed: 16, steer: false },          // a beat after the hit, then the next journey
  boss: { view: 'top', speed: 12, steer: false },
  cleared: { view: 'chase', speed: 80, steer: true },
  meteors: { view: 'chase', speed: 85, steer: true },
  complete: { view: 'chase', speed: 130, steer: true },
  finale: { view: 'finale', speed: 0, steer: false },
  idle: { view: 'chase', speed: 0, steer: false },
};

export class Campaign {
  constructor() {
    this.level = 0;
    this.phase = 'idle';
    this.t = 0;
    this.newRun();
  }

  // fresh mastery levels for every run
  newRun() { this.levels = buildLevels(); }

  get L() { return this.levels[this.level]; }
  get cfg() { return PHASES[this.phase]; }
  get count() { return 3; }                               // sectors: L1–L2, L3–L4, the Warden
  get total() { return this.levels.length - 1; }          // angle levels (4)
  get journeyTime() { return this.L.journey ?? 7; }
  get firstOfGroup() { return this.level === 0 || this.levels[this.level - 1].group !== this.L.group; }

  start(level) {
    this.level = level;
    this.enter('journey');
  }

  enter(phase) {
    this.phase = phase;
    this.t = 0;
    this.spawned = 0;
    this.spawnT = 0.8;
    this.destroyed = 0;
    this.missed = 0;
    this.announced = false;
  }

  // ctx: { raiders, field, ship, boss, sector(level), announce(title, sub), spawnBoss(),
  //        spawnRaider(skill), spawnMeteor(pos, size, vel), levelComplete(group), portalPassed() }
  update(dt, ctx) {
    this.t += dt;
    const L = this.L;
    const ship = ctx.ship.position;
    switch (this.phase) {
      case 'journey':
        if (!this.announced) { this.announced = true; ctx.sector(this.level); }
        // the level starts once the ship has flown through the portal
        if ((ctx.portalPassed && ctx.portalPassed()) || this.t > this.journeyTime + 3) this.enter('contact');
        break;
      case 'contact':
        if (this.t > 1.4) {
          if (L.boss) { this.enter('boss'); ctx.spawnBoss(); } else this.enter('battle');
        }
        break;
      case 'boss':
        if (ctx.boss.defeated && ctx.raiders.count === 0 && this.t > 1) {
          this.enter('cleared');
          ctx.announce('WARDEN DOWN', '');
        }
        break;
      case 'battle':
        // one target per level: it is the question
        if (ctx.raiders.count > 0) break;
        if (this.spawned < 1) {
          this.spawnT -= dt;
          if (this.spawnT <= 0) { ctx.spawnRaider(L.skill); this.spawned++; }
        } else this.enter('won');
        break;
      case 'won':
        // a beat to read the worked answer, then the next journey (or the sector's meteor field)
        if (this.t > 3.1) {
          if (L.groupEnd) {
            this.enter('cleared');
            ctx.announce('CLEAR', '');
          } else this.start(this.level + 1);
        }
        break;
      case 'cleared':
        if (this.t > 2.4) {
          if (L.meteors) {
            this.enter('meteors');
            ctx.announce('', '');            // the horn only: no name on screen
          } else {
            this.enter('complete');
            ctx.levelComplete(L.group);
          }
        }
        break;
      case 'meteors':
        this.spawnT -= dt;
        if (this.spawned < L.meteors && this.spawnT <= 0) {
          const size = rand(3.2, 6.5 + L.skill * 0.6);
          ctx.spawnMeteor({ x: rand(-26, 26), y: rand(2, 15), z: ship.z - rand(560, 700) }, size,
            { x: rand(-3, 3), y: rand(-1.5, 1.5), z: rand(8, 22) });
          this.spawned++;
          this.spawnT = rand(0.65, 1.15) - L.skill * 0.06;
        }
        if (this.spawned >= L.meteors && ctx.field.liveCount === 0 && this.t > 2) {
          this.enter('complete');
          ctx.levelComplete(L.group);
        }
        break;
      case 'complete':
        // wait for the stars moment to finish (it closes by itself)
        if (this.t > 1.2) {
          if (this.level < this.levels.length - 1) this.start(this.level + 1);
          else this.enter('finale');
        }
        break;
      default:
        break;
    }
  }

}
