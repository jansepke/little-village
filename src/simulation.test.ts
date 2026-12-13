import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeWorkers, allWorkers, needs, stationTile, advance, availableWood, carriedResource, constructionStatus, createWorld, edgeRoute, isEmpty, placeBuilding, placeHouse, placeHut, RULES, type World } from './simulation';

test('a free hut can be placed with no starting resources; occupied and invalid tiles are rejected', () => {
  const world = createWorld({ size: 9 });
  const hut = placeHut(world, { x: 4, y: 4 });
  assert.ok(hut); assert.equal(hut.wood, 0); assert.equal(hut.built, false);
  assert.equal(placeHut(world, { x: 4, y: 4 }), null);
  assert.equal(placeHut(world, world.trees[0].tile), null);
  for (const tile of [{ x: -1, y: 0 }, { x: 9, y: 0 }, { x: .5, y: 2 }]) assert.equal(isEmpty(world, tile), false);
});

test('construction requires worker travel and work, and completes without wood', () => {
  const world = createWorld({ size: 9 }); const hut = placeHut(world, { x: 4, y: 4 })!;
  advance(world, .05); assert.equal(world.worker.phase, 'building'); assert.equal(hut.built, false);
  advance(world, 1); assert.ok(hut.progress > 0 && hut.progress < 1);
  advance(world, RULES.buildSeconds); assert.equal(hut.built, true); assert.equal(hut.wood, 0);
});

test('logs remain carried until the worker actually returns to the correct hut', () => {
  const world = createWorld({ size: 9 }); const hut = placeHut(world, { x: 4, y: 4 })!;
  for (let i = 0; i < 1000 && world.worker.phase !== 'to-hut'; i++) advance(world, .05);
  assert.equal(world.worker.phase, 'to-hut'); assert.equal(world.worker.carried, RULES.bundle);
  assert.equal(hut.wood, 0); assert.equal(world.delivered, 0);
  for (let i = 0; i < 1000 && hut.wood === 0; i++) advance(world, .05);
  assert.equal(hut.wood, RULES.bundle); assert.equal(world.delivered, RULES.bundle); assert.equal(world.worker.carried, 0);
});

test('new construction waits for an active task to finish and precedes later gathering tasks', () => {
  const world = createWorld({ size: 9 }); const first = placeHut(world, { x: 4, y: 4 })!;
  advance(world, .1); const second = placeHut(world, { x: 5, y: 4 })!;
  for (let i = 0; i < 1000 && !first.built; i++) advance(world, .05);
  assert.equal(second.built, false);
  advance(world, .05); assert.equal(world.worker.job?.buildingId, second.id); assert.equal(world.worker.job?.kind, 'build');
  for (let i = 0; i < 1000 && !second.built; i++) advance(world, .05);
  assert.equal(second.built, true); assert.equal(first.wood, 0);
});

test('edge routes and all worker movement remain on tile edges, even through occupied neighbourhoods', () => {
  assert.deepEqual(edgeRoute({ x: 0, y: 0 }, { x: 2, y: 1 }), [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }]);
  const world = createWorld({ size: 9 });
  for (let x = 3; x < 6; x++) for (let y = 3; y < 6; y++) placeHut(world, { x, y });
  for (let i = 0; i < 8000; i++) {
    advance(world, .05);
    const { x, y } = world.worker.position;
    assert.ok(Number.isInteger(x) || Number.isInteger(y), 'one coordinate stays on the edge lattice');
    assert.ok(x >= 0 && y >= 0 && x <= world.size && y <= world.size);
  }
  assert.ok(world.buildings.every(h => h.built)); assert.ok(world.delivered > 0);
});

test('separate hut inventories fill fairly and stop exactly at capacity', () => {
  const world = createWorld({ size: 9 }); const a = placeHut(world, { x: 3, y: 3 })!; const b = placeHut(world, { x: 5, y: 5 })!;
  b.capacity = 5;
  advance(world, 400);
  assert.equal(a.wood, a.capacity); assert.equal(b.wood, 5);
  assert.equal(world.delivered, a.capacity + 5); assert.equal(world.worker.job, null); assert.equal(world.queue.length, 0);
  advance(world, 60); assert.equal(world.delivered, a.capacity + 5);
});

test('reserved trees are unique and depleted trees regrow without blocking work', () => {
  const world = createWorld({ size: 9 }); placeHut(world, { x: 3, y: 3 }); placeHut(world, { x: 5, y: 5 });
  advance(world, 9);
  const reservations = world.trees.filter(t => t.reservedBy !== null).map(t => t.reservedBy);
  assert.equal(new Set(reservations).size, reservations.length);
  advance(world, 400);
  assert.ok(world.trees.every(t => t.regrow === 0 && t.reservedBy === null));
  assert.ok(world.buildings.every(h => h.wood === h.capacity));
});

test('a serialized mid-task world resumes with identical results', () => {
  const original = createWorld({ size: 9 }); placeHut(original, { x: 4, y: 4 }); advance(original, 11);
  const restored = JSON.parse(JSON.stringify(original));
  advance(original, 120); advance(restored, 120);
  assert.deepEqual(restored, original);
});

function stockedWorld(logs: number) {
  const world = createWorld({ size: 9 });
  const hut = placeHut(world, { x: 4, y: 4 })!;
  hut.built = true; hut.progress = 1; hut.wood = logs;
  world.queue = []; world.delivered = logs;
  return { world, hut };
}

function until(world: World, condition: () => boolean, seconds = 120) {
  for (let i = 0; i < seconds * 20 && !condition(); i++) advance(world, .05);
  assert.ok(condition(), 'expected state was reached');
}

test('unfunded house sites wait without blocking a free woodcutter placed later', () => {
  const world = createWorld({ size: 9 });
  const house = placeHouse(world, { x: 5, y: 5 })!;
  assert.equal(house.cost, 4); assert.equal(house.materials, 0);
  assert.equal(constructionStatus(world, house), 'Waiting for wood');
  advance(world, 10); assert.equal(world.worker.job, null); assert.equal(house.progress, 0);
  const hut = placeHut(world, { x: 4, y: 4 })!;
  until(world, () => house.built);
  assert.ok(hut.built); assert.equal(house.materials, 4); assert.equal(house.progress, 1);
});

test('queued houses reserve distinct logs without removing them before collection', () => {
  const { world, hut } = stockedWorld(12);
  const houses = [{ x: 3, y: 4 }, { x: 5, y: 4 }, { x: 4, y: 3 }, { x: 4, y: 6 }].map(tile => placeHouse(world, tile)!);
  advance(world, .05);
  assert.equal(hut.wood, 12); assert.equal(hut.reservedWood, 12); assert.equal(availableWood(world), 0);
  const funded = [world.worker.job!, ...world.queue].filter(j => j.kind === 'build');
  assert.equal(funded.length, 3);
  assert.deepEqual(funded.map(j => j.buildingId), houses.slice(0, 3).map(h => h.id));
  assert.equal(constructionStatus(world, houses[3]), 'Waiting for wood');
  until(world, () => houses.every(h => h.built), 240);
  assert.equal(hut.reservedWood, 0);
});

test('construction consumes four logs via two visible deliveries before any building work', () => {
  const { world, hut } = stockedWorld(12);
  const house = placeHouse(world, { x: 7, y: 7 })!;
  until(world, () => world.worker.phase === 'to-deliver');
  assert.equal(hut.wood, 10); assert.equal(hut.reservedWood, 2);
  assert.equal(world.worker.carried, 2); assert.equal(house.materials, 0); assert.equal(house.progress, 0);
  until(world, () => house.materials === 2);
  assert.equal(world.worker.carried, 0); assert.equal(house.progress, 0);
  until(world, () => house.materials === 4);
  assert.equal(hut.wood, 8); assert.equal(hut.reservedWood, 0); assert.equal(house.built, false);
  until(world, () => house.built);
  assert.equal(house.materials, 4);
});

test('two available logs are delivered immediately, then the resident gathers the rest before building', () => {
  const { world, hut } = stockedWorld(2);
  hut.capacity = 2;
  const house = placeHouse(world, { x: 7, y: 7 })!;
  advance(world, .05);
  assert.equal(hut.reservedWood, 2);
  assert.equal(world.worker.job?.buildingId, house.id);
  until(world, () => house.materials === 2);
  assert.equal(house.progress, 0);
  assert.equal(house.built, false);
  assert.equal(world.worker.job, null, 'the partial delivery releases its worker');
  const restored: World = JSON.parse(JSON.stringify(world));
  until(world, () => world.worker.job?.kind === 'gather');
  assert.equal(house.materials, 2);
  while (!house.built && world.time < 200) {
    advance(world, .05);
    if (house.materials < house.cost) assert.equal(house.progress, 0);
  }
  assert.equal(house.built, true);
  assert.equal(house.materials, 4);
  const remainingTime = world.time - restored.time;
  advance(restored, remainingTime);
  assert.equal(restored.buildings.find(b => b.id === house.id)!.built, true);
  assert.equal(restored.buildings.find(b => b.id === house.id)!.materials, 4);
  assert.equal(restored.delivered, world.delivered);
});

test('new wood goes to the oldest unfinished site even while its first delivery is in transit', () => {
  const { world, hut } = stockedWorld(2);
  hut.capacity = 2;
  world.villageLife = true;
  // Bring in workers before adding sites, and keep this fixture's stock controlled.
  for (const tree of world.trees) tree.regrow = 10000;
  advance(world, 5);
  const older = placeHouse(world, { x: 7, y: 7 })!;
  const newer = placeHouse(world, { x: 6, y: 5 })!;
  until(world, () => allWorkers(world).some(w => w.job?.buildingId === older.id && w.phase === 'to-deliver'));
  hut.wood = 2; world.delivered += 2;
  advance(world, .05);
  assert.equal(hut.reservedWood, 0, 'newer sites cannot claim wood still needed by the older site');
  assert.ok(![...world.queue, ...allWorkers(world).flatMap(w => w.job ? [w.job] : [])].some(j => j.buildingId === newer.id));
  until(world, () => older.built);
  assert.equal(older.materials, 4);
  assert.equal(newer.materials, 0);
  assert.ok(!allWorkers(world).some(w => w.job?.buildingId === newer.id));
  hut.wood = 2; world.delivered += 2;
  until(world, () => newer.materials === 2);
  assert.equal(newer.built, false);
});

test('even one available log can be delivered without blocking free hut construction', () => {
  const { world, hut } = stockedWorld(1);
  hut.capacity = 1;
  for (const tree of world.trees) tree.regrow = 10000;
  const house = placeHouse(world, { x: 5, y: 5 })!;
  const freeHut = placeHut(world, { x: 5, y: 4 })!;
  until(world, () => house.materials === 1 && freeHut.built);
  assert.equal(house.progress, 0);
  assert.equal(house.built, false);
  assert.equal(hut.reservedWood, 0);
});

test('a house can collect its cost from two different local stores', () => {
  const { world, hut } = stockedWorld(2);
  const other = placeHut(world, { x: 5, y: 4 })!;
  other.built = true; other.progress = 1; other.wood = 2;
  world.delivered += 2; world.queue = [];
  // Avoid gathering jobs while inspecting the allocation, without deleting trees.
  hut.capacity = 2; other.capacity = 2;
  const house = placeHouse(world, { x: 7, y: 7 })!;
  advance(world, .05);
  assert.equal(hut.reservedWood, 2); assert.equal(other.reservedWood, 2);
  assert.equal(world.worker.job?.transfers.length, 2);
  until(world, () => house.built);
  assert.equal(house.materials, 4); assert.equal(hut.reservedWood + other.reservedWood, 0);
});

test('wood is conserved and reservations survive serialization during a construction delivery', () => {
  const { world } = stockedWorld(12);
  const houses = [{ x: 5, y: 5 }, { x: 3, y: 3 }, { x: 7, y: 7 }].map(tile => placeHouse(world, tile)!);
  until(world, () => world.worker.phase === 'to-deliver');
  const restored: World = JSON.parse(JSON.stringify(world));
  for (let i = 0; i < 3600; i++) {
    advance(world, .05); advance(restored, .05);
    const freshLogsInTransit = world.worker.job?.kind === 'gather' ? world.worker.carried : 0;
    assert.equal(world.delivered + freshLogsInTransit, world.worker.carried + world.buildings.reduce((sum, b) => sum + b.wood + b.materials, 0));
    for (const building of world.buildings) {
      assert.ok(building.reservedWood >= 0 && building.reservedWood <= building.wood);
      assert.ok(building.materials <= building.cost);
    }
  }
  assert.ok(houses.every(h => h.built)); assert.deepEqual(restored, world);
});

function foodVillage() {
  const world = createWorld({ size: 9 });
  const farm = placeBuilding(world, { x: 3, y: 4 }, 'farm')!;
  const bakery = placeBuilding(world, { x: 5, y: 4 }, 'bakery')!;
  const house = placeHouse(world, { x: 7, y: 7 })!;
  for (const b of world.buildings) { b.built = true; b.progress = 1; b.materials = b.cost; }
  world.queue = [];
  return { world, farm, bakery, house };
}

test('the entire chain builds from zero resources, including sites placed before the woodcutter', () => {
  const world = createWorld({ size: 9 });
  const bakery = placeBuilding(world, { x: 5, y: 3 }, 'bakery')!;
  const house = placeHouse(world, { x: 4, y: 3 })!;
  const farm = placeBuilding(world, { x: 3, y: 3 }, 'farm')!;
  placeHut(world, { x: 4, y: 4 });
  until(world, () => house.bread === 2, 360);
  assert.ok(world.buildings.every(b => b.built));
  assert.ok(farm.wheat >= 0 && bakery.bread >= 0);
  assert.ok(world.harvestedWheat >= 4 && world.bakedBread >= 2);
  assert.equal(world.deliveredBread, 2);
});

test('crops grow unattended and a bakery without wheat never blocks the sowing task', () => {
  const { world, farm, bakery } = foodVillage();
  until(world, () => farm.crop === 'growing');
  assert.equal(world.worker.job, null); assert.equal(bakery.wheat, 0); assert.equal(bakery.bread, 0);
  advance(world, RULES.growSeconds / 2);
  assert.equal(farm.crop, 'growing'); assert.ok(farm.growth > 0); assert.equal(farm.wheat, 0);
  until(world, () => world.worker.phase === 'harvesting');
  assert.equal(farm.crop, 'ripe'); assert.equal(farm.wheat, 0);
  until(world, () => world.harvestedWheat > 0);
  assert.equal(world.harvestedWheat, RULES.harvestYield);
});

test('wheat stays in transit until delivered and baking consumes it only after the work finishes', () => {
  const { world, farm, bakery } = foodVillage();
  until(world, () => world.worker.phase === 'to-deliver' && carriedResource(world) === 'wheat');
  assert.equal(world.worker.carried, 2); assert.equal(bakery.wheat, 0); assert.equal(bakery.bread, 0);
  assert.equal(farm.reservedWheat, 0);
  until(world, () => world.worker.phase === 'baking');
  assert.equal(bakery.wheat, 2); assert.equal(bakery.bread, 0);
  advance(world, RULES.bakeSeconds / 2); assert.equal(bakery.wheat, 2); assert.equal(bakery.bread, 0);
  until(world, () => world.bakedBread > 0);
  assert.equal(bakery.wheat, 0); assert.equal(world.bakedBread, 2);
});

test('two bakeries cannot reserve the same wheat', () => {
  const { world, farm } = foodVillage();
  const second = placeBuilding(world, { x: 5, y: 5 }, 'bakery')!;
  second.built = true; second.progress = 1;
  farm.wheat = 2; world.harvestedWheat = 2; farm.crop = 'growing';
  advance(world, .05);
  assert.equal(farm.reservedWheat, 2);
  assert.equal([world.worker.job, ...world.queue].filter(j => j?.kind === 'bake').length, 1);
  assert.equal(second.wheat, 0);
});

test('bread collection visits multiple bakeries if needed and never appears at home before delivery', () => {
  const { world, farm, bakery, house } = foodVillage();
  const second = placeBuilding(world, { x: 6, y: 4 }, 'bakery')!;
  second.built = true; second.progress = 1; second.bread = 1; bakery.bread = 1;
  farm.crop = 'growing'; world.bakedBread = 2;
  until(world, () => world.worker.phase === 'to-deliver' && carriedResource(world) === 'bread');
  assert.equal(world.worker.carried, 1); assert.equal(house.bread, 0);
  until(world, () => house.bread === 1);
  assert.equal(world.worker.job?.kind, 'supply');
  until(world, () => house.bread === 2);
  assert.equal(bakery.reservedBread + second.reservedBread, 0);
  assert.equal(world.deliveredBread, 2);
});

test('two homes cannot claim the same loaves; food stores stop at their capacities', () => {
  const { world, farm, bakery, house } = foodVillage();
  const other = placeHouse(world, { x: 5, y: 5 })!;
  other.built = true; other.progress = 1;
  bakery.bread = 2; world.bakedBread = 2;
  advance(world, .05);
  assert.equal(bakery.reservedBread, 2);
  assert.equal([world.worker.job, ...world.queue].filter(j => j?.kind === 'supply').length, 1);
  until(world, () => house.bread === 2 && other.bread === 2);
  advance(world, 300);
  assert.equal(farm.wheat, RULES.wheatCapacity); assert.equal(bakery.bread, RULES.breadCapacity);
  assert.equal(house.bread, RULES.homeBreadCapacity); assert.equal(other.bread, RULES.homeBreadCapacity);
  assert.equal(world.worker.job, null); assert.equal(world.queue.length, 0);
});

test('food stays conserved and a serialized wheat delivery resumes identically', () => {
  const { world } = foodVillage();
  until(world, () => world.worker.phase === 'to-deliver' && carriedResource(world) === 'wheat');
  const restored: World = JSON.parse(JSON.stringify(world));
  for (let i = 0; i < 4000; i++) {
    advance(world, .05); advance(restored, .05);
    const wheatInTransit = carriedResource(world) === 'wheat' ? world.worker.carried : 0;
    const breadInTransit = carriedResource(world) === 'bread' ? world.worker.carried : 0;
    assert.equal(world.harvestedWheat, world.buildings.reduce((sum, b) => sum + b.wheat, 0) + wheatInTransit + world.bakedBread);
    assert.equal(world.bakedBread, world.buildings.reduce((sum, b) => sum + b.bread, 0) + breadInTransit);
    for (const b of world.buildings) {
      assert.ok(b.reservedWheat >= 0 && b.reservedWheat <= b.wheat);
      assert.ok(b.reservedBread >= 0 && b.reservedBread <= b.bread);
      assert.ok(b.wheat >= 0 && b.bread >= 0);
    }
  }
  assert.deepEqual(restored, world);
});


function livingVillage() {
  const world = createWorld({ size: 9, villageLife: true });
  placeHut(world, { x: 3, y: 3 });
  placeBuilding(world, { x: 4, y: 3 }, 'farm');
  placeBuilding(world, { x: 5, y: 3 }, 'bakery');
  placeHouse(world, { x: 4, y: 5 });
  placeHouse(world, { x: 5, y: 5 });
  placeBuilding(world, { x: 3, y: 5 }, 'playground');
  return world;
}

test('the opening train brings three residents and its one-tile station stays occupied', () => {
  const world = createWorld({ size: 9, villageLife: true });
  assert.equal(activeWorkers(world).length, 0);
  assert.equal(isEmpty(world, stationTile(world)), false);
  advance(world, RULES.trainSeconds + .1);
  assert.equal(activeWorkers(world).length, 3);
  assert.deepEqual(needs(world), { total: 3, homes: 0, bread: 0, play: 0, juice: 0, breadRequired: false, juiceRequired: false });
  advance(world, 500);
  assert.equal(activeWorkers(world).length, 3, 'unmet needs never remove residents');
  assert.equal(world.train.trips, 1, 'no fulfilled needs means no further arrivals');
});

test('residents share construction work without abandoning active jobs', () => {
  const world = createWorld({ size: 9, villageLife: true });
  for (let x = 3; x <= 5; x++) placeHut(world, { x, y: 3 });
  until(world, () => activeWorkers(world).length === 3);
  assert.equal(allWorkers(world).filter(w => w.job?.kind === 'build').length, 3);
  const jobs = allWorkers(world).map(w => w.job!.id);
  advance(world, .1);
  assert.deepEqual(allWorkers(world).map(w => w.job!.id), jobs);
  advance(world, 200);
  assert.ok(world.buildings.every(b => b.built && b.wood === b.capacity));
});

test('needs require walking home, eating real bread and visiting a playground', () => {
  const world = createWorld({ size: 9, villageLife: true });
  const house = placeHouse(world, { x: 0, y: 0 })!;
  const playground = placeBuilding(world, { x: 0, y: 1 }, 'playground')!;
  house.built = playground.built = true; house.bread = 2;
  advance(world, RULES.trainSeconds + .1);
  assert.equal(needs(world).homes, 0, 'placing a home does not fulfil the need');
  assert.equal(needs(world).bread, 0, 'stored bread is not a meal');
  assert.equal(needs(world).play, 0, 'placing a playground does not fulfil the need');
  // Exercise eating after the bread stage has unlocked.
  advance(world, 15);
  const extra=JSON.parse(JSON.stringify(world.residents[0]));
  for(let i=0;i<3;i++) world.residents.push({...extra,position:{x:4,y:9},route:[],job:null,phase:'idle',homeId:null,settled:false,lastMeal:null,lastPlay:null});
  world.train.trips=2;world.train.phase='away';
  until(world, () => needs(world).homes === 2 && needs(world).bread === 2 && needs(world).play === 6);
  assert.equal(house.bread, 0);
  assert.equal(world.eatenBread, 2);
  assert.equal(allWorkers(world).filter(w => w.homeId === house.id).length, 2);
  assert.equal(world.train.trips, 2, 'unfulfilled housing and bread delay the next train');
  advance(world, RULES.mealGrace + 1);
  assert.equal(needs(world).bread, 0, 'meals must be renewed');
});

test('the full needs loop invites newcomers without requiring empty housing slots', () => {
  const world = livingVillage();
  until(world, () => world.train.trips === 2, 600);
  assert.equal(activeWorkers(world).length, 6);
  assert.equal(world.buildings.filter(b => b.kind === 'house').length, 2, 'four places suffice to invite a group of three');
  advance(world, 600);
  assert.equal(activeWorkers(world).length, 6, 'missing homes prevent the third wave');
  assert.equal(needs(world).homes, 4, 'newcomers can wait safely for another home');
  placeHouse(world, { x: 6, y: 5 });
  until(world, () => needs(world).homes === 6, 200);
});

test('the welcome timer resets if housing becomes unfulfilled before an invitation', () => {
  const world = createWorld({ size: 9, villageLife: true });
  advance(world, 20);
  for (const w of allWorkers(world)) { w.settled = true; w.homeId = 999; w.lastMeal = world.time - RULES.mealGrace + 3; w.lastPlay = world.time; }
  advance(world, 2);
  assert.ok(world.train.happySeconds > 1);
  world.worker.settled=false;
  advance(world, 2);
  assert.equal(world.train.happySeconds, 0);
  assert.equal(world.train.phase, 'away');
});

test('concurrent work and meals conserve goods, capacities and reservations', () => {
  const world = livingVillage();
  for (let i = 0; i < 10000; i++) {
    advance(world, .05);
    const workers = activeWorkers(world);
    const jobs = [...world.queue, ...workers.flatMap(w => w.job ? [w.job] : [])];
    for (const b of world.buildings) {
      for (const [resource, key] of [['wood', 'reservedWood'], ['wheat', 'reservedWheat'], ['bread', 'reservedBread']] as const) {
        assert.ok(b[key] >= 0 && b[key] <= b[resource]);
        const claims = jobs.reduce((sum, j) => sum + (j.kind === 'eat' && resource === 'bread' && j.buildingId === b.id ? 1 : 0)
          + (j.kind === 'build' && resource === 'wood' || j.kind === 'bake' && resource === 'wheat' || j.kind === 'supply' && resource === 'bread'
            ? j.transfers.filter(t => t.sourceId === b.id).reduce((s, t) => s + t.amount - t.collected, 0) : 0), 0);
        assert.equal(b[key], claims);
      }
      assert.ok(b.bread <= (b.kind === 'house' ? RULES.homeBreadCapacity : RULES.breadCapacity));
      assert.ok(b.wheat <= RULES.wheatCapacity);
      assert.ok(b.wood <= b.capacity);
    }
    const carried = (resource: string) => workers.filter(w => carriedResource(world, w) === resource).reduce((s, w) => s + w.carried, 0);
    assert.equal(world.bakedBread, world.eatenBread + carried('bread') + world.buildings.reduce((s, b) => s + b.bread, 0));
    assert.equal(world.harvestedWheat, world.bakedBread + carried('wheat') + world.buildings.reduce((s, b) => s + b.wheat, 0));
    assert.equal(world.delivered, world.buildings.reduce((s, b) => s + b.wood + b.materials, 0) + workers.filter(w => w.job?.kind === 'build').reduce((s, w) => s + w.carried, 0));
    const productive = jobs.filter(j => !['move-in', 'eat', 'play'].includes(j.kind));
    assert.equal(new Set(productive.map(j => j.buildingId)).size, productive.length);
  }
});

test('a multi-resident world resumes identically mid-meal and mid-train journey', () => {
  const world = livingVillage();
  until(world, () => allWorkers(world).some(w => w.phase === 'eating'), 400);
  const restored: World = JSON.parse(JSON.stringify(world));
  advance(world, 200); advance(restored, 200);
  assert.deepEqual(restored, world);
  const journey = createWorld({ size: 9, villageLife: true }); advance(journey, 1.5);
  const resumed: World = JSON.parse(JSON.stringify(journey));
  advance(journey, 30); advance(resumed, 30);
  assert.deepEqual(resumed, journey);
});


test('the opening wave needs homes and play, while bread stays locked', () => {
  const world=createWorld({size:9,villageLife:true});advance(world,20);
  assert.equal(needs(world).breadRequired,false);assert.equal(needs(world).juiceRequired,false);
  allWorkers(world).forEach(w=>{w.settled=true;w.lastPlay=world.time;});
  world.worker.lastPlay=null;
  advance(world,10);assert.equal(world.train.phase,'away');
  world.worker.lastPlay=world.time;
  advance(world,RULES.welcomeSeconds+.1);assert.equal(world.train.phase,'announced');
  assert.equal(needs(world).bread,0);
  until(world,()=>world.train.trips===2);
  assert.equal(needs(world).breadRequired,true);assert.equal(needs(world).juiceRequired,false);
});

test('the second wave retains homes and play, adds bread, and the third adds juice', () => {
  const world=createWorld({size:9,villageLife:true});advance(world,20);
  allWorkers(world).forEach(w=>{w.settled=true;w.lastPlay=world.time;});
  until(world,()=>world.train.trips===2);advance(world,20);
  allWorkers(world).forEach(w=>{w.settled=true;w.lastPlay=world.time;});
  advance(world,10);assert.equal(world.train.phase,'away');
  allWorkers(world).forEach(w=>w.lastMeal=world.time);
  world.worker.settled=false;
  advance(world,10);assert.equal(world.train.phase,'away','bread does not replace housing');
  world.worker.settled=true;
  advance(world,RULES.welcomeSeconds+.1);assert.equal(world.train.phase,'announced');
  until(world,()=>world.train.trips===3);
  assert.equal(needs(world).breadRequired,true);assert.equal(needs(world).juiceRequired,true);
  assert.equal(activeWorkers(world).length,9);
});
