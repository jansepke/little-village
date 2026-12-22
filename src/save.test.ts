import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocalSave, SAVE_KEY, SAVE_VERSION, decodeSave, encodeSave, type SavedGame } from './save';
import { activeWorkers, advance, createWorld, placeBuilding, type World } from './simulation';

class MemoryStorage {
  values = new Map<string, string>();
  failWrites = false;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new Error('Storage full');
    this.values.set(key, value);
  }
}
const snapshot = (world = createWorld({ villageLife: true })): SavedGame => ({ world, paused: true, view: { zoom: 1.4, pan: { x: 27, y: -12 } } });
function village() {
  const world = createWorld({ villageLife: true });
  for (const [kind, x, y] of [['woodcutter', 3, 3], ['farm', 4, 3], ['bakery', 5, 3], ['house', 4, 5], ['house', 5, 5], ['playground', 3, 5]] as const) placeBuilding(world, { x, y }, kind);
  return world;
}

test('no local save starts normally; a versioned save restores world, camera and pause state', () => {
  const storage = new MemoryStorage();
  const saves = new LocalSave(() => storage);
  assert.equal(saves.load(), null);
  assert.equal(saves.warning, null);
  const state = snapshot();
  assert.equal(saves.save(state), true);
  const restored = new LocalSave(() => storage).load();
  assert.deepEqual(restored, state);
  assert.notEqual(restored!.world, state.world, 'restoration uses an independent snapshot');
});

test('real autosave round trips accept every sampled stage of a working six-resident village', () => {
  const world = village(), storage = new MemoryStorage(), saves = new LocalSave(() => storage);
  const phases = new Set<string>();
  for (let i = 0; i < 1600; i++) {
    advance(world, .25);
    for (const worker of activeWorkers(world)) phases.add(worker.phase);
    const state = snapshot(world);
    saves.save(state);
    assert.deepEqual(saves.load(), state);
  }
  assert.equal(activeWorkers(world).length, 6);
  for (const phase of ['to-deliver', 'building', 'chopping', 'sowing', 'harvesting', 'baking', 'eating', 'playing', 'moving-in']) assert.ok(phases.has(phase), phase + ' was saved');
});

test('saved in-flight goods and reservations resume without duplicating wood, wheat or bread', () => {
  const world = village(), storage = new MemoryStorage(), saves = new LocalSave(() => storage);
  const covered = new Set<string>();
  for (let i = 0; i < 4000 && covered.size < 3; i++) {
    advance(world, .05);
    const worker = activeWorkers(world).find(w => w.phase === 'to-deliver' && !covered.has(w.job!.kind));
    if (!worker) continue;
    covered.add(worker.job!.kind);
    saves.save(snapshot(world));
    const restored = saves.load()!.world;
    const original: World = JSON.parse(JSON.stringify(world));
    advance(original, 160); advance(restored, 160);
    assert.deepEqual(restored, original);
  }
  assert.deepEqual(covered, new Set(['build', 'bake', 'supply']));
});

test('saved games do not advance while the browser is closed', () => {
  const storage = new MemoryStorage(), saves = new LocalSave(() => storage);
  const world = village(); advance(world, 24);
  saves.save(snapshot(world));
  assert.deepEqual(new LocalSave(() => storage).load()!.world, world);
});

test('malformed, incompatible or dangling-reference saves are rejected without overwriting them', () => {
  const valid = JSON.stringify({ version: SAVE_VERSION, ...snapshot(village()) });
  const broken = JSON.parse(valid); broken.world.queue[0].buildingId = 999;
  const route = JSON.parse(valid); route.world.worker.route = [{ x: .3, y: .4 }];
  for (const raw of ['{', 'null', '{}', valid.replace(`"version":${SAVE_VERSION}`, '"version":99'), JSON.stringify(broken), JSON.stringify(route)]) {
    const storage = new MemoryStorage(); storage.setItem(SAVE_KEY, raw);
    const saves = new LocalSave(() => storage);
    assert.equal(saves.load(), null);
    assert.ok(saves.warning);
    assert.equal(saves.save(snapshot()), false);
    assert.equal(storage.getItem(SAVE_KEY), raw);
  }
});

test('unavailable storage never prevents playing and a later successful save clears the warning', () => {
  const storage = new MemoryStorage(); let unavailable = true;
  const saves = new LocalSave(() => { if (unavailable) throw new Error('SecurityError'); return storage; });
  assert.equal(saves.load(), null);
  assert.equal(saves.save(snapshot()), false);
  assert.ok(saves.warning);
  unavailable = false;
  assert.equal(saves.save(snapshot()), true);
  assert.equal(saves.warning, null);
});

test('failed writes leave the previous save intact', () => {
  const storage = new MemoryStorage(), saves = new LocalSave(() => storage);
  const state = snapshot(); saves.save(state);
  storage.failWrites = true;
  assert.equal(saves.save(snapshot(village())), false);
  assert.ok(saves.warning);
  assert.deepEqual(new LocalSave(() => storage).load(), state);
});

test('confirmed Start fresh replaces even an unreadable save and restores as an empty meadow', () => {
  const storage = new MemoryStorage(); storage.setItem(SAVE_KEY, 'broken');
  const saves = new LocalSave(() => storage); saves.load();
  const fresh = snapshot(); fresh.paused = false;
  assert.equal(saves.save(fresh, true), true);
  assert.equal(saves.warning, null);
  assert.deepEqual(new LocalSave(() => storage).load(), fresh);
  assert.equal(decodeSave(storage.getItem(SAVE_KEY)!)!.world.buildings.length, 0);
});

test('a portable save replaces another browser’s village only on a successful write', () => {
  const storage = new MemoryStorage();
  const destination = new LocalSave(() => storage);
  assert.ok(destination.save(snapshot()));
  const original = storage.getItem(SAVE_KEY);

  const world = village();
  advance(world, 65);
  const exported = snapshot(world);
  const imported = decodeSave(encodeSave(exported));
  assert.deepEqual(imported, exported);
  assert.ok(imported);

  storage.failWrites = true;
  assert.equal(destination.save(imported, true), false);
  assert.equal(storage.getItem(SAVE_KEY), original);

  storage.failWrites = false;
  assert.ok(destination.save(imported, true));
  assert.deepEqual(destination.load(), exported);
});
