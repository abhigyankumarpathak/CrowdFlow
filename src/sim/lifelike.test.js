import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { SCENARIOS } from '../lib/scenarios';
import { behaviorValues } from './behavior';
import { WAIT_BINS, balkChance, renegeHazard } from './lifelike';
import { createSimulation, runSimulation } from './simulation';
import { buildVenue } from './venue';

const V = behaviorValues();
const scenario = (key, changes = {}) => {
  const { settings, venue } = SCENARIOS.find((s) => s.key === key).make();
  return { settings: { ...settings, lifelike: true, ...changes }, venue };
};

function run(settings, venue, seed = 1, options = {}) {
  const network = venue ? buildVenue(venue, settings.stations, { avoidLines: true }) : null;
  const simulation = createSimulation(settings, { seed, network, ...options });
  while (simulation.step());
  return simulation;
}

/** Everyone ends in exactly one outcome, and nobody is in two places at once. */
function checkEveryone(simulation) {
  const s = simulation.summary();
  expect(s.finished + s.leftEarly + s.stillThere).toBe(simulation.people.length);
  // Everyone who left, or is on the way out, has exactly one reason.
  const reasons = Object.values(s.lifelike?.reasons ?? {}).reduce((n, k) => n + k, 0);
  if (s.lifelike) expect(reasons).toBe(simulation.people.filter((p) => p.state === 'gone' || p.state === 'leaving').length);
  const seen = new Set();
  for (const station of simulation.stations) {
    for (const p of station.line) {
      expect(seen.has(p)).toBe(false);
      seen.add(p);
      expect(p.state).toBe('waiting');
    }
  }
  for (const p of simulation.people) {
    if (p.state === 'waiting') expect(seen.has(p)).toBe(true);
    if (p.state === 'gone') expect(p.homeGroup).toBeUndefined();
    expect(p.group.life?.thoughts ?? 0).toBeLessThan(300);
  }
  return s;
}

describe('Lifelike visitors off', () => {
  it('gives exactly the results of a plan without the setting', () => {
    const settings = exampleSettings();
    const network = buildVenue(exampleVenue(), settings.stations);
    const off = runSimulation({ ...settings, lifelike: false, crowd: 'families', behavior: { patienceMinutes: 3 } }, { seed: 4, network });
    expect(off).toEqual(runSimulation(settings, { seed: 4, network }));
  });
});

describe('Lifelike visitors are fair and repeatable', () => {
  it('gives the same results for the same seed', { timeout: 60000 }, () => {
    const { settings, venue } = scenario('festival', { needs: true });
    expect(run(settings, venue, 3).summary()).toEqual(run(settings, venue, 3).summary());
  });

  it('meets two staffing plans with exactly the same people', () => {
    const a = scenario('food', { crowd: 'needs', needs: true });
    const b = structuredClone(a);
    b.settings.stations[0].staff = 4;
    b.settings.stations[1].staff = 2;
    const [simA, simB] = [a, b].map(({ settings, venue }) => createSimulation(settings, { seed: 9, network: buildVenue(venue, settings.stations) }));
    const traits = (sim) =>
      sim.people.map((p) => {
        const { patience, need, error, wanders, crowdPull, stamina, timeBudget, arriveBefore, interest } = p.group.life;
        return [p.kind, p.speed, p.female, p.restroomEvery, p.restroomDue, patience, need, error, wanders, crowdPull, stamina, timeBudget, arriveBefore, interest];
      });
    expect(traits(simA)).toEqual(traits(simB));
    // Their choices differ with the staffing, but nobody else's numbers move because of it.
    while (simA.step());
    while (simB.step());
    expect(simA.summary()).not.toEqual(simB.summary());
  });
});

describe('lines', () => {
  it('balking rises smoothly as a line gets longer', () => {
    const chances = Array.from({ length: 30 }, (_, n) => balkChance(n * 60, 10 * 60, V.balkSoftness));
    expect(chances[0]).toBe(0);
    for (let n = 1; n < chances.length; n++) expect(chances[n]).toBeGreaterThan(chances[n - 1]);
    expect(chances[3]).toBeLessThan(0.05);
    expect(chances[25]).toBeGreaterThan(0.95);
  });

  it('more people behind means less leaving, and being last means more', () => {
    const at = (behind) => renegeHazard({ waited: 300, remaining: 300, drained: 400, tolerance: 600, behind }, V);
    expect(at(0)).toBeGreaterThan(at(1) * 1.5);
    for (let b = 1; b < 20; b++) expect(at(b + 1)).toBeLessThan(at(b));
  });

  it('leaving is likeliest partway through a wait', () => {
    const at = (waited, remaining) => renegeHazard({ waited, remaining, drained: 600, tolerance: 600, behind: 3 }, V);
    expect(at(300, 300)).toBeGreaterThan(at(30, 570));
    expect(at(300, 300)).toBeGreaterThan(at(570, 30));
  });

  it('in a busy event, the share leaving by minutes waited peaks partway through', () => {
    const reached = WAIT_BINS.map(() => 0);
    const left = WAIT_BINS.map(() => 0);
    for (let seed = 1; seed <= 4; seed++) {
      const { settings, venue } = scenario('food', { crowd: 'mixed', attendance: 600 });
      for (const place of run(settings, venue, seed).summary().lifelike.places) {
        place.byWait.forEach((b, i) => {
          reached[i] += b.reached;
          left[i] += b.left;
        });
      }
    }
    const rates = reached.map((r, i) => (r >= 30 ? left[i] / r : null));
    const known = rates.filter((r) => r !== null);
    const peak = rates.indexOf(Math.max(...known));
    expect(peak).toBeGreaterThan(0);
    expect(rates[0]).toBeLessThan(rates[peak]);
  });

  it('balks less when more staff make the line shorter', () => {
    const balks = (staff) => {
      const { settings, venue } = scenario('food', { crowd: 'mixed' });
      settings.stations[0].staff = staff;
      settings.stations[1].staff = 6 - staff;
      return run(settings, venue, 2).summary().lifelike.places[0].balked;
    };
    expect(balks(4)).toBeLessThan(balks(2));
  });
});

describe('everyone is accounted for', () => {
  it.each(SCENARIOS.map((s) => s.key))('in the %s scenario, with needs on', { timeout: 60000 }, (key) => {
    const { settings, venue } = scenario(key, { needs: true });
    const simulation = run(settings, venue, 5, { bodies: true });
    const s = checkEveryone(simulation);
    expect(s.finished).toBeGreaterThan(simulation.people.length * 0.5);
    expect(Object.values(s.lifelike.reasons).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  it('with walking turned off', () => {
    const { settings } = scenario('career', { needs: true });
    checkEveryone(run(settings, null, 6));
  });
});

describe('groups', () => {
  it('that split up to keep a place in line always come back together', () => {
    const { settings, venue } = scenario('food', { crowd: 'families', needs: true, attendance: 600 });
    settings.behavior = { holdSpot: 1, restroomHours: 1.5, childRestroomHours: 1 };
    // Enough stalls that the restroom trip is shorter than the wait: only then does one keep the place.
    settings.stations = settings.stations.map((s) => (s.category === 'restroom' ? { ...s, spots: 12 } : s));
    const simulation = run(settings, venue, 7);
    expect(simulation.summary().lifelike.splits).toBeGreaterThan(5);
    for (const p of simulation.people) {
      if (p.state === 'gone') expect(p.group.members).toContain(p);
    }
    checkEveryone(simulation);
  });
});

describe('needs', () => {
  it('send a believable share of people to the restroom', () => {
    const { settings, venue } = scenario('career', { needs: true, crowd: 'students' });
    const simulation = run(settings, venue, 8);
    const restroom = settings.stations.findIndex((s) => s.category === 'restroom');
    const visits = simulation.summary().places[restroom].visits;
    // Three hours, adults about every 3.5 hours, many leave sooner: well under one visit each.
    expect(visits / simulation.people.length).toBeGreaterThan(0.15);
    expect(visits / simulation.people.length).toBeLessThan(0.9);
  });
});

describe('scheduled sessions', () => {
  it('release everyone still there at the end time', () => {
    const { settings, venue } = scenario('festival');
    const stage = settings.stations.findIndex((s) => s.category === 'stage');
    const end = settings.stations[stage].endMinute * 60;
    const simulation = createSimulation(settings, { seed: 3, network: buildVenue(venue, settings.stations) });
    while (simulation.time < end - 1) simulation.step();
    expect(simulation.stations[stage].inside).toBeGreaterThan(20);
    while (simulation.time < end + 1) simulation.step();
    expect(simulation.stations[stage].inside).toBe(0);
  });
});

describe('opening time', () => {
  it('lets a line build before the doors open and serves nobody early', () => {
    const { settings, venue } = scenario('food', { opensAtMinute: 20 });
    const network = buildVenue(venue, settings.stations, { avoidLines: true });
    const simulation = createSimulation(settings, { seed: 3, network });
    while (simulation.time < 20 * 60 - 1 && simulation.step());
    expect(simulation.people.some((p) => p.state === 'served' || p.finishedAt !== null)).toBe(false);
    const waiting = simulation.stations.reduce((n, s) => n + s.line.length, 0);
    expect(waiting).toBeGreaterThan(10);
    while (simulation.step());
    checkEveryone(simulation);
  });

  it('works the same with Lifelike visitors off', () => {
    const settings = { ...exampleSettings(), opensAtMinute: 15 };
    const simulation = createSimulation(settings, { seed: 2 });
    while (simulation.time < 15 * 60 - 1 && simulation.step());
    expect(simulation.people.some((p) => p.state === 'served' || p.finishedAt !== null)).toBe(false);
    while (simulation.step());
    expect(simulation.summary().finished).toBeGreaterThan(0);
  });
});

describe('speed', () => {
  it('keeps 500 people moving well within a frame', () => {
    const { settings, venue } = scenario('festival', { attendance: 500, needs: true });
    const network = buildVenue(venue, settings.stations);
    const simulation = createSimulation(settings, { seed: 1, network, bodies: true });
    const t0 = performance.now();
    let steps = 0;
    while (simulation.step()) steps++;
    // Even at 10x speed the page shows 20 steps a second; this is far below that budget.
    expect((performance.now() - t0) / steps).toBeLessThan(2);
  }, 60000);
});

describe('waiting around', () => {
  it('never keeps anyone standing in one spot for long', () => {
    const { settings, venue } = scenario('food', { needs: true });
    const network = buildVenue(venue, settings.stations, { avoidLines: true });
    const simulation = createSimulation(settings, { seed: 2, network });
    const since = new Map();
    let longest = 0;
    while (simulation.step()) {
      for (const p of simulation.people) {
        const goal = p.group.life?.goal;
        if (!goal?.idle) continue;
        if (!since.has(goal)) since.set(goal, simulation.time);
        longest = Math.max(longest, simulation.time - since.get(goal));
      }
    }
    expect(since.size).toBeGreaterThan(20);
    // One stand lasts at most the limit, plus the short walk to the spot.
    expect(longest).toBeLessThan(V.standMinutes * 60 * 1.3 + 120);
  });

  it('draws everyone waiting for their group inside the venue', () => {
    const { settings, venue } = scenario('conference', { needs: true, attendance: 400 });
    const again = createSimulation(settings, { seed: 1, network: buildVenue(venue, settings.stations, { avoidLines: true }), bodies: true });
    let outside = 0;
    while (again.step()) {
      if (again.time % 60) continue;
      for (const p of again.people) {
        if (!p.body || p.state !== 'gathering') continue;
        if (p.body.x < 0 || p.body.y < 0 || p.body.x > venue.width || p.body.y > venue.height) outside++;
      }
    }
    expect(outside).toBe(0);
  }, 60000);
});

describe('booths and shows', () => {
  it('have people wait at a booth in rows along its front', () => {
    const { settings, venue } = scenario('career');
    const network = buildVenue(venue, settings.stations, { avoidLines: true });
    const booth = settings.stations.findIndex((s) => s.category === 'booth');
    const { slots, out } = network.lines[booth];
    // The first row runs along the booth: the same distance out, side by side.
    const depth = (cell) => (out[0] ? cell % network.grid.cols : Math.floor(cell / network.grid.cols));
    expect(new Set(slots.slice(0, 5).map(depth)).size).toBe(1);
    expect(slots.length).toBeGreaterThan(10);
  });

  it('let an audience leave from where each group stood', () => {
    const { settings, venue } = scenario('festival');
    const stage = settings.stations.findIndex((s) => s.category === 'stage');
    const network = buildVenue(venue, settings.stations, { avoidLines: true });
    const simulation = createSimulation(settings, { seed: 3, network });
    const end = settings.stations[stage].endMinute * 60;
    while (simulation.time < end + 2) simulation.step();
    const starts = new Set(
      simulation.people.filter((p) => p.group.visits?.some((v) => v.options?.includes(stage)) && p.group.route).map((p) => p.group.route.points[0].join()),
    );
    expect(starts.size).toBeGreaterThan(10);
  });
});
