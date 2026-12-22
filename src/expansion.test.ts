import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeWorkers, advance, availableBuildings, allWorkers, BUILDINGS, carriedResource, createWorld, fishMeals, flowerVisits, isEmpty, walkableEdge, needs, placeBuilding, removeBuilding, RULES, stationTile, trainArrivalSeconds, trainDepartureSeconds, type BuildingKind, type Resource, type World } from './simulation';
import { decodeSave, SAVE_VERSION } from './save';
import { railLength, railSample, RAIL_RADIUS } from './railway';

function until(world: World, condition: () => boolean, seconds = 1000) {
  for (let i = 0; i < seconds * 10 && !condition(); i++) advance(world, .1);
  assert.ok(condition(), 'expected state reached');
}
function juiceVillage() {
  const world = createWorld({ villageLife: true });
  const sites: [BuildingKind, number, number][] = [['woodcutter',4,15],['farm',5,15],['bakery',6,16],['house',4,16],['house',5,16],['house',6,17],['playground',4,17],['quarry',5,14],['orchard',7,14],['press',7,15]];
  for (const [kind,x,y] of sites) assert.ok(placeBuilding(world,{x,y},kind));
  return world;
}
const encoded = (world: World) => JSON.stringify({ version: SAVE_VERSION, world, paused: false, view: { zoom: 2.4, pan: { x: -220, y: 0 } } });

test('fresh games have a 19 by 19 grid, an edge station and forests in the expanded area', () => {
  const w=createWorld({villageLife:true});
  assert.equal(w.size,19); assert.deepEqual(stationTile(w),{x:9,y:18});
  assert.ok(isEmpty(w,{x:18,y:18})); assert.equal(isEmpty(w,{x:19,y:18}),false);
  assert.ok(w.trees.some(t=>t.tile.y>9));
  assert.ok(w.trees.every(t=>t.id<w.nextId));
});

test('railway follows both lower edges and rounds the corner continuously', () => {
  const n=19, length=railLength(n), start=railSample(n,0), end=railSample(n,length);
  assert.ok(Math.abs((start.point.x-start.point.y)+n)<1e-9);
  assert.ok(Math.abs((end.point.x-end.point.y)-n)<1e-9);
  const bendStart=n-RAIL_RADIUS, bendEnd=bendStart+Math.PI*RAIL_RADIUS/2;
  for (const d of [bendStart,bendEnd]) {
    const before=railSample(n,d-1e-5),after=railSample(n,d+1e-5);
    assert.ok(Math.hypot(before.point.x-after.point.x,before.point.y-after.point.y)<.00003);
    assert.ok(Math.hypot(before.direction.x-after.direction.x,before.direction.y-after.direction.y)<.00003);
  }
  for(let d=0;d<length;d+=.1) {
    const p=railSample(n,d).point;
    assert.ok(p.x>=n || p.y>=n,'track stays outside building tiles');
  }
  assert.ok(trainArrivalSeconds(createWorld()) > trainDepartureSeconds(createWorld()));
});

test('stone-dependent sites placed before the quarry do not block bootstrapping stone production', () => {
  const w=createWorld({villageLife:true});
  const press=placeBuilding(w,{x:7,y:15},'press')!;
  const orchard=placeBuilding(w,{x:7,y:14},'orchard')!;
  const quarry=placeBuilding(w,{x:5,y:14},'quarry')!;
  placeBuilding(w,{x:4,y:15},'woodcutter');
  assert.equal(BUILDINGS.quarry.stoneCost,undefined);
  assert.equal(press.stoneCost,4); assert.equal(orchard.stoneCost,2);
  until(w,()=>press.built && orchard.built);
  assert.ok(quarry.built);
  assert.equal(press.stoneMaterials,4); assert.equal(orchard.stoneMaterials,2);
  assert.ok(w.minedStone>=6);
});

test('construction carries stone physically and never builds before both resources arrive', () => {
  const w=createWorld({villageLife:true}); advance(w,5);
  const hut=placeBuilding(w,{x:4,y:15},'woodcutter')!, quarry=placeBuilding(w,{x:5,y:14},'quarry')!;
  for(const b of [hut,quarry]) {b.built=true;b.progress=1;b.materials=b.cost;}
  hut.wood=4;hut.capacity=4;quarry.stone=2;w.queue=[];
  const orchard=placeBuilding(w,{x:7,y:14},'orchard')!;
  until(w,()=>allWorkers(w).some(p=>p.phase==='to-deliver' && carriedResource(w,p)==='stone'));
  assert.equal(orchard.stoneMaterials,0);
  assert.equal(orchard.progress,0);
  assert.equal(orchard.built,false);
  const clone=decodeSave(encoded(w)); assert.ok(clone);
  const original:World=JSON.parse(JSON.stringify(w));
  advance(original,100);advance(clone.world,100);assert.deepEqual(clone.world,original);
  assert.ok(clone.world.buildings.find(b=>b.id===orchard.id)!.built);
});

test('the complete wood, stone and juice economy reaches a third group without preloaded goods', () => {
  const w=juiceVillage();
  until(w,()=>w.train.trips===2);
  assert.equal(needs(w).breadRequired,true);assert.equal(needs(w).juiceRequired,false);
  until(w,()=>w.train.trips===3,1200);
  assert.equal(activeWorkers(w).length,9);
  until(w,()=>w.drunkJuice>=9,600);
  assert.ok(w.buildings.every(b=>b.built));
  assert.ok(w.pickedApples>0 && w.pressedJuice>0 && w.drunkJuice>=9);
  advance(w,400); assert.equal(activeWorkers(w).length,9,'more housing is needed to invite the fourth group');
  assert.ok(decodeSave(encoded(w)), 'nine-resident village accepts autosave');
});

test('bread gates the third group; juice begins only after that group arrives', () => {
  const w=juiceVillage();
  w.buildings=w.buildings.filter(b=>!['quarry','orchard','press','farm','bakery'].includes(b.kind));
  until(w,()=>w.train.trips===2);
  placeBuilding(w,{x:7,y:17},'house');placeBuilding(w,{x:8,y:17},'house');
  advance(w,500);
  assert.equal(needs(w).homes,6);assert.equal(w.train.trips,2);
  assert.equal(needs(w).breadRequired,true);assert.equal(needs(w).juiceRequired,false);
  placeBuilding(w,{x:5,y:15},'farm');placeBuilding(w,{x:6,y:16},'bakery');
  until(w,()=>w.train.trips===3,600);
  assert.equal(needs(w).juiceRequired,true);
});

test('all six goods stay conserved and reservations stay exclusive with concurrent workers', () => {
  const w=juiceVillage();
  const keys={wood:'reservedWood',stone:'reservedStone',wheat:'reservedWheat',bread:'reservedBread',apples:'reservedApples',juice:'reservedJuice',fish:'reservedFish',wool:'reservedWool'} as const;
  const snapshots=new Set<string>();
  for(let i=0;i<3200;i++) {
    advance(w,.25);
    const people=activeWorkers(w), jobs=[...w.queue,...people.flatMap(p=>p.job ? [p.job] : [])];
    for(const b of w.buildings) {
      for(const resource of Object.keys(keys) as Resource[]) {
        const key=keys[resource];
        const claims=jobs.reduce((sum,j)=>sum+j.transfers.filter(t=>t.sourceId===b.id && (t.resource ?? (j.kind==='bake' ? 'wheat' : j.kind==='supply' ? 'bread' : 'wood'))===resource).reduce((s,t)=>s+t.amount-t.collected,0)
          +(j.buildingId===b.id && (j.kind==='eat' && resource==='bread' || j.kind==='drink' && resource==='juice') ? 1 : 0),0);
        assert.equal(b[key],claims);assert.ok(b[resource]>=b[key]);
      }
      assert.ok(b.materials<=b.cost && b.stoneMaterials<=b.stoneCost);
      assert.ok(b.stone<=RULES.stoneCapacity && b.apples<=RULES.appleCapacity && b.juice<=(b.kind==='house' ? 2 : RULES.juiceCapacity));
    }
    const stock=(r:Resource)=>w.buildings.reduce((s,b)=>s+b[r],0)+people.filter(p=>carriedResource(w,p)===r).reduce((s,p)=>s+p.carried,0);
    assert.equal(w.minedStone,stock('stone')+w.buildings.reduce((s,b)=>s+b.stoneMaterials,0));
    assert.equal(w.pickedApples,stock('apples')+w.pressedJuice);
    assert.equal(w.pressedJuice,stock('juice')+w.drunkJuice);
    assert.equal(w.bakedBread,stock('bread')+w.eatenBread);
    for(const p of people) if(['drinking','pressing','picking','mining'].includes(p.phase) && !snapshots.has(p.phase)) {
      const saved=decodeSave(encoded(w)); assert.ok(saved,p.phase+' accepts autosave');
      const copy:World=JSON.parse(JSON.stringify(w)); advance(copy,80);advance(saved.world,80);assert.deepEqual(saved.world,copy);
      snapshots.add(p.phase);
    }
  }
  assert.equal(snapshots.size,4);
});

test('legacy local saves expand to 19 tiles without losing an in-flight delivery or residents', () => {
  const w=createWorld({size:9,villageLife:true}); advance(w,5);
  const hut=placeBuilding(w,{x:4,y:4},'woodcutter')!;hut.built=true;hut.progress=1;hut.wood=2;w.queue=[];
  placeBuilding(w,{x:5,y:5},'house');
  until(w,()=>allWorkers(w).some(p=>p.phase==='to-deliver'));
  const data=JSON.parse(JSON.stringify({version:1,world:w,paused:true,view:{zoom:1,pan:{x:0,y:0}}}));
  for(const b of data.world.buildings) for(const key of ['stone','reservedStone','stoneCost','stoneMaterials','apples','reservedApples','juice','reservedJuice']) delete b[key];
  for(const p of [data.world.worker,...data.world.residents]) { delete p.cargo;delete p.lastDrink; }
  for(const key of ['minedStone','pickedApples','pressedJuice','drunkJuice']) delete data.world[key];
  const restored=decodeSave(JSON.stringify(data));assert.ok(restored);
  assert.equal(restored.world.size,19);assert.equal(activeWorkers(restored.world).length,3);
  assert.equal(restored.world.buildings.length,2);
  assert.deepEqual(restored.world.worker.position,w.worker.position);
  assert.equal(restored.world.worker.carried,w.worker.carried);
  assert.equal(restored.view.pan.y,-220);
  assert.ok(restored.world.trees.length>w.trees.length);
  advance(restored.world,200);
  assert.ok(restored.world.buildings.find(b=>b.kind==='house')!.built);
  assert.ok(decodeSave(encoded(restored.world)));
});

test('a house can receive juice while bread is short, without a stalled bread job blocking it', () => {
  const world=createWorld(); world.train.trips=3;
  const house=placeBuilding(world,{x:5,y:5},'house')!;
  const bakery=placeBuilding(world,{x:5,y:4},'bakery')!;
  const press=placeBuilding(world,{x:6,y:5},'press')!;
  for(const b of [house,bakery,press]) { b.built=true;b.progress=1;b.materials=b.cost;b.stoneMaterials=b.stoneCost; }
  bakery.bread=1;press.juice=2;
  until(world,()=>house.juice===2);
  assert.equal(house.bread,0);
  assert.equal(press.reservedJuice,0);
});

test('rocky hills occupy free tiles, reduce forest density and remain unchanged after saving', () => {
  for(let i=0;i<20;i++) {
    const w=createWorld({villageLife:true});
    assert.ok(w.mountains.length>=4);
    assert.equal(w.trees.length,20);
    assert.equal(new Set([...w.mountains,...w.trees,...w.buildings,{tile:stationTile(w)}].map(o=>`${o.tile.x},${o.tile.y}`)).size,w.mountains.length+w.trees.length+1);
    for(const mountain of w.mountains) assert.equal(placeBuilding(w,mountain.tile,'quarry'),null);
    assert.deepEqual(decodeSave(encoded(w))!.world.mountains,w.mountains);
  }
});

test('quarry workers mine at a hill and carry stone back before it enters the quarry stock', () => {
  const w=createWorld();
  const quarry=placeBuilding(w,{x:5,y:14},'quarry')!;
  quarry.built=true;quarry.progress=1;quarry.materials=quarry.cost;
  until(w,()=>w.worker.phase==='mining');
  const hill=w.mountains.find(m=>m.id===w.worker.job!.mountainId)!;
  assert.ok(hill);
  assert.ok(w.worker.position.x===hill.tile.x || w.worker.position.x===hill.tile.x+1);
  assert.ok(w.worker.position.y===hill.tile.y || w.worker.position.y===hill.tile.y+1);
  until(w,()=>w.worker.phase==='stone-return');
  assert.equal(quarry.stone,0);assert.equal(w.worker.carried,2);assert.equal(w.worker.cargo,'stone');
  const life=createWorld({villageLife:true});advance(life,30);
  // Exercise the new return phase through the same persistent world format.
  const snapshot:World=JSON.parse(JSON.stringify(w));
  snapshot.villageLife=true;snapshot.train.trips=1;snapshot.residents=life.residents;
  assert.ok(decodeSave(encoded(snapshot)));
  until(w,()=>quarry.stone===2);
  assert.equal(w.worker.carried,0);assert.equal(w.minedStone,2);
});

test('version two saves gain hills and a central station without losing an occupied station candidate or active tree job', () => {
  const w=createWorld({villageLife:true});advance(w,30);
  const hut=placeBuilding(w,{x:4,y:15},'woodcutter')!;
  hut.built=true;hut.progress=1;w.queue=[];
  until(w,()=>allWorkers(w).some(p=>p.job?.kind==='gather'));
  w.station={x:4,y:18}; // The old station left the future central tile available.
  const occupant=placeBuilding(w,{x:9,y:18},'house')!;assert.ok(occupant);
  const data=JSON.parse(encoded(w));data.version=2;delete data.world.mountains;delete data.world.station;
  const restored=decodeSave(JSON.stringify(data));assert.ok(restored);
  assert.notDeepEqual(stationTile(restored.world),occupant.tile);
  assert.ok(restored.world.buildings.some(b=>b.id===occupant.id));
  const gather=allWorkers(restored.world).find(p=>p.job?.kind==='gather')!;
  assert.ok(restored.world.trees.some(t=>t.id===gather.job!.treeId));
  advance(restored.world,180);
  assert.ok(restored.world.delivered>0);
});

test('the long train approach finishes before people leave the central station', () => {
  const w=createWorld({villageLife:true}), duration=trainArrivalSeconds(w);
  assert.ok(duration>14 && duration>trainDepartureSeconds(w)*2);
  advance(w,duration-.2);assert.equal(activeWorkers(w).length,0);
  advance(w,.3);assert.equal(activeWorkers(w).length,3);
  assert.ok(activeWorkers(w).every(p=>p.position.y===w.size && p.position.x>=stationTile(w).x && p.position.x<=stationTile(w).x+1));
});


test('the entire railway including inner sleepers clears the raised map corner', () => {
  const n=19;
  for(let d=0;d<=railLength(n);d+=.025) {
    const {point,direction}=railSample(n,d);
    for(const offset of [-.26,.26]) {
      const x=point.x-direction.y*offset, y=point.y+direction.x*offset;
      assert.ok(x>=n || y>=n, 'railway never crosses a ground tile');
      if(x>=n && y>=n) assert.ok((x+y-2*n)*22>22, 'sleepers clear the 18px raised corner with drawing margin');
    }
  }
});

test('the building menu follows the needs introduced by each arriving group', () => {
  const w=createWorld({villageLife:true});
  const basics=['woodcutter','house','playground'];
  for(const trips of [0,1]) {w.train.trips=trips;assert.deepEqual(availableBuildings(w),basics);}
  w.train.trips=2;assert.deepEqual(availableBuildings(w),[...basics,'farm','bakery']);
  w.train.trips=3;assert.deepEqual(availableBuildings(w),[...basics,'farm','bakery','quarry','orchard','press']);
});

test('wood and stone arrive in parallel and an autosave resumes both deliveries', () => {
  const world = createWorld({ villageLife: true });
  until(world, () => world.train.trips === 1);
  const hut = placeBuilding(world, { x: 6, y: 17 }, 'woodcutter')!;
  const quarry = placeBuilding(world, { x: 11, y: 17 }, 'quarry')!;
  const orchard = placeBuilding(world, { x: 8, y: 17 }, 'orchard')!;
  for (const source of [hut, quarry]) {
    source.built = true;
    source.progress = 1;
    source.materials = source.cost;
  }
  world.queue = [];
  for (const worker of activeWorkers(world)) worker.position = { x: 9, y: 17 };
  hut.wood = orchard.cost;
  hut.capacity = hut.wood;
  quarry.stone = RULES.stoneCapacity;

  until(world, () => activeWorkers(world).filter(worker => worker.job?.buildingId === orchard.id && worker.phase === 'to-deliver').length === 2);
  const carriers = activeWorkers(world).filter(worker => worker.job?.buildingId === orchard.id);
  assert.deepEqual(new Set(carriers.map(worker => worker.cargo)), new Set(['wood', 'stone']));
  assert.equal(orchard.progress, 0);
  assert.equal(orchard.materials, 0);
  assert.equal(orchard.stoneMaterials, 0);

  const resumed = decodeSave(encoded(world));
  assert.ok(resumed);
  advance(world, 20);
  advance(resumed.world, 20);
  assert.deepEqual(resumed.world, world);
  assert.equal(orchard.built, true);
  assert.equal(orchard.materials, orchard.cost);
  assert.equal(orchard.stoneMaterials, orchard.stoneCost);
});

test('a save made with one mixed construction job resumes without claiming or delivering supplies twice', () => {
  const world = createWorld({ villageLife: true });
  until(world, () => world.train.trips === 1);
  const hut = placeBuilding(world, { x: 7, y: 17 }, 'woodcutter')!;
  const quarry = placeBuilding(world, { x: 10, y: 17 }, 'quarry')!;
  const orchard = placeBuilding(world, { x: 8, y: 17 }, 'orchard')!;
  for (const source of [hut, quarry]) {
    source.built = true;
    source.progress = 1;
    source.materials = source.cost;
  }
  // Old saves scheduled both materials in one job. This worker has picked up two logs.
  hut.wood = hut.reservedWood = 2;
  hut.capacity = 2;
  quarry.stone = RULES.stoneCapacity;
  quarry.reservedStone = 2;
  world.queue = [];
  Object.assign(world.worker, {
    position: { x: 7, y: 17 }, route: [{ x: 8, y: 17 }], phase: 'to-deliver',
    carried: 2, cargo: 'wood', job: {
      id: world.nextId++, kind: 'build', buildingId: orchard.id, treeId: null,
      transfers: [
        { sourceId: hut.id, resource: 'wood', amount: 4, collected: 2 },
        { sourceId: quarry.id, resource: 'stone', amount: 2, collected: 0 },
      ],
    },
  });
  const resumed = decodeSave(encoded(world));
  assert.ok(resumed);
  advance(resumed.world, .1);
  assert.equal(activeWorkers(resumed.world).filter(worker => worker.job?.buildingId === orchard.id).length, 1);
  assert.ok(resumed.world.queue.every(job => job.buildingId !== orchard.id));
  const site = resumed.world.buildings.find(building => building.id === orchard.id)!;
  until(resumed.world, () => site.built, 60);
  assert.equal(site.materials, orchard.cost);
  assert.equal(site.stoneMaterials, orchard.stoneCost);
  assert.equal(resumed.world.minedStone + RULES.stoneCapacity, resumed.world.buildings.find(building => building.id === quarry.id)!.stone + site.stoneMaterials);
});

test('residents rest at home, reload there, and leave when a job opens', () => {
  const world = createWorld({ villageLife: true });
  const home = placeBuilding(world, { x: 9, y: 17 }, 'house')!;
  Object.assign(home, { built: true, progress: 1, materials: home.cost });
  until(world, () => activeWorkers(world).filter(worker => worker.phase === 'resting').length === 2);
  assert.equal(activeWorkers(world).filter(worker => worker.homeId === null && worker.phase === 'idle').length, 1);
  const resumed = decodeSave(encoded(world));
  assert.ok(resumed);
  // Three free sites give both resting workers and the unhoused worker a task.
  for (const x of [6, 7, 8]) assert.ok(placeBuilding(resumed.world, { x, y: 17 }, 'woodcutter'));
  advance(resumed.world, .05);
  assert.equal(activeWorkers(resumed.world).filter(worker => worker.phase === 'leaving-home').length, 2);
  const midExit = decodeSave(encoded(resumed.world));
  assert.ok(midExit);
  until(midExit.world, () => midExit.world.buildings.every(building => building.built));
});

test('the fourth wave waits for juice and unlocks actual flower garden visits', () => {
  const world = createWorld({ villageLife: true });
  until(world, () => world.train.trips === 1);
  // Advance the invitation logic with settled residents and recent meals.
  while (world.train.trips < 3) {
    for (const worker of activeWorkers(world)) {
      worker.settled = true;
      worker.lastPlay = world.time;
      worker.lastMeal = world.time;
    }
    const next = world.train.trips + 1;
    until(world, () => world.train.trips === next, 80);
  }
  for (const worker of activeWorkers(world)) {
    worker.settled = true;
    worker.lastPlay = world.time;
    worker.lastMeal = world.time;
  }
  advance(world, 30);
  assert.equal(world.train.trips, 3);
  assert.equal(world.train.phase, 'away');
  assert.ok(!availableBuildings(world).includes('garden'));
  for (const worker of activeWorkers(world)) worker.lastDrink = world.time;
  until(world, () => world.train.trips === 4, 80);
  assert.equal(activeWorkers(world).length, 12);
  assert.ok(availableBuildings(world).includes('garden'));
  const garden = placeBuilding(world, { x: 8, y: 17 }, 'garden')!;
  Object.assign(garden, { built: true, progress: 1, materials: garden.cost });
  assert.equal(flowerVisits(world), 0);
  until(world, () => flowerVisits(world) === 12);
  const resumed = decodeSave(encoded(world));
  assert.ok(resumed);
  assert.equal(flowerVisits(resumed.world), 12);
  assert.equal(removeBuilding(resumed.world, garden.id), true);
  assert.equal(flowerVisits(resumed.world), 0);
});

test('cancelling a site refunds delivered and carried wood and releases the rest', () => {
  const world = createWorld({ villageLife: true });
  until(world, () => world.train.trips === 1);
  const hut = placeBuilding(world, { x: 6, y: 17 }, 'woodcutter')!;
  const site = placeBuilding(world, { x: 8, y: 17 }, 'press')!;
  Object.assign(hut, { built: true, progress: 1, wood: 3, capacity: 4 });
  site.materials = 1;
  world.queue = [];
  world.trees = []; // Isolate refunds from newly gathered logs.
  until(world, () => activeWorkers(world).some(w => w.job?.buildingId === site.id && w.phase === 'to-deliver' && w.carried === 2));
  advance(world, .1);
  assert.equal(removeBuilding(world, site.id), true);
  assert.equal(hut.reservedWood, 0);
  assert.equal(world.salvage?.wood, 3);
  assert.ok(isEmpty(world, site.tile));
  const resumed = decodeSave(encoded(world));
  assert.ok(resumed);
  advance(resumed.world, 1);
  assert.equal(resumed.world.salvage?.wood, 0);
  assert.equal(resumed.world.buildings[0].wood, 4);
});

test('removing a home releases resting residents and lets them settle elsewhere', () => {
  const world = createWorld({ villageLife: true });
  const home = placeBuilding(world, { x: 8, y: 17 }, 'house')!;
  Object.assign(home, { built: true, progress: 1, materials: home.cost });
  until(world, () => activeWorkers(world).some(w => w.phase === 'resting'));
  assert.ok(removeBuilding(world, home.id));
  assert.ok(activeWorkers(world).every(w => !w.settled && w.homeId === null));
  assert.ok(decodeSave(encoded(world)));
  const next = placeBuilding(world, home.tile, 'house')!;
  Object.assign(next, { built: true, progress: 1, materials: next.cost });
  until(world, () => needs(world).homes === 2);
});

test('a version-three save on a full map gains three lakes while retaining its village and railway', () => {
  const world = createWorld({ villageLife: true });
  world.lakes = [];
  for (let x=0;x<world.size;x++) for (let y=0;y<world.size;y++) {
    if (isEmpty(world,{x,y})) placeBuilding(world,{x,y},'house');
  }
  const old = JSON.parse(encoded(world));
  old.version = 3;
  delete old.world.lakes;
  const upgraded = decodeSave(JSON.stringify(old));
  assert.ok(upgraded);
  const expanded=upgraded.world;
  assert.equal(expanded.size,23);
  assert.deepEqual(expanded.station,{x:world.station.x+4,y:world.station.y+4});
  assert.equal(expanded.buildings.length,world.buildings.length);
  assert.deepEqual(expanded.buildings.map(b=>b.tile),world.buildings.map(b=>({x:b.tile.x+4,y:b.tile.y+4})));
  assert.equal(expanded.lakes.length,12);
  assert.ok(expanded.lakes.every(tile=>!isEmpty(expanded,tile)));
  assert.deepEqual(decodeSave(encoded(expanded))!.world,expanded);
});

test('the fifth wave requires flower visits and fish makes a round trip through the kitchen', () => {
  const world=createWorld({villageLife:true});
  until(world,()=>world.train.trips===1);
  while (world.train.trips < 4) {
    for (const worker of activeWorkers(world)) {
      worker.settled=true;
      worker.lastPlay=worker.lastMeal=worker.lastDrink=world.time;
    }
    const next=world.train.trips+1;
    until(world,()=>world.train.trips===next,80);
  }
  for(const worker of activeWorkers(world)) {
    worker.settled=true;
    worker.lastPlay=worker.lastMeal=worker.lastDrink=world.time;
  }
  advance(world,35);
  assert.equal(world.train.trips,4);
  assert.equal(world.train.phase,'away');
  assert.ok(!availableBuildings(world).includes('fishing-hut'));
  for(const worker of activeWorkers(world)) worker.seenFlowers=true;
  until(world,()=>world.train.trips===5,80);
  assert.equal(activeWorkers(world).length,15);
  assert.ok(availableBuildings(world).includes('fish-kitchen'));

  const fishingHut=placeBuilding(world,{x:4,y:15},'fishing-hut')!;
  const kitchen=placeBuilding(world,{x:5,y:15},'fish-kitchen')!;
  const farm=placeBuilding(world,{x:6,y:16},'farm')!;
  for(const building of [fishingHut,kitchen,farm]) Object.assign(building,{built:true,progress:1,materials:building.cost,stoneMaterials:building.stoneCost});
  for(let i=0;i<2000 && !activeWorkers(world).some(w=>w.phase==='fish-return');i++) {
    advance(world,.1);
    for(const worker of activeWorkers(world)) {
      assert.ok(worker.route.every((point,i)=>walkableEdge(world,i ? worker.route[i-1] : worker.position,point)));
    }
  }
  assert.ok(activeWorkers(world).some(w=>w.phase==='fish-return' && w.cargo==='fish'));
  assert.equal(fishingHut.fish,0);
  assert.equal(fishMeals(world),0);
  const restored=decodeSave(encoded(world));
  assert.ok(restored);
  until(restored.world,()=>fishMeals(restored.world)>0,160);
  assert.ok(restored.world.buildings.every(b=>b.fish>=0 && b.reservedFish<=b.fish && b.fingers>=0 && b.reservedFingers<=b.fingers));
});

test('the lake upgrade leaves an ordinary village and its in-flight deliveries in place', () => {
  const world = juiceVillage();
  until(world, () => activeWorkers(world).some(w => w.phase === 'to-deliver'));
  const old = JSON.parse(encoded(world));
  old.version = 3;
  delete old.world.lakes;
  for (const building of old.world.buildings) {
    for (const field of ['fish', 'reservedFish', 'fingers', 'reservedFingers']) delete building[field];
  }

  const loaded = decodeSave(JSON.stringify(old));
  assert.ok(loaded);
  assert.equal(loaded.world.size, world.size);
  assert.deepEqual(loaded.world.buildings, world.buildings);
  assert.deepEqual(loaded.world.queue, world.queue);
  assert.deepEqual(allWorkers(loaded.world), allWorkers(world));
  assert.ok(loaded.world.lakes.length > 0);
  for (const worker of allWorkers(loaded.world)) {
    assert.ok(worker.route.every((point, i) => walkableEdge(loaded.world, i ? worker.route[i-1] : worker.position, point)));
  }
  until(loaded.world, () => loaded.world.buildings.some(b => b.kind === 'house' && b.built), 160);
});

test('large houses unlock with flowers and reserve exactly four places', () => {
  const world = createWorld({ villageLife: true });
  assert.ok(!availableBuildings(world).includes('large-house'));
  while (world.train.trips < 4) {
    for (const worker of allWorkers(world)) {
      worker.settled = true;
      worker.lastPlay = worker.lastMeal = worker.lastDrink = world.time;
    }
    const next = world.train.trips + 1;
    until(world, () => world.train.trips === next, 80);
  }
  assert.ok(availableBuildings(world).includes('large-house'));
  for (const worker of allWorkers(world)) worker.settled = false;
  const home = placeBuilding(world, {x: 8, y: 17}, 'large-house')!;
  Object.assign(home, {built:true, progress:1, materials:home.cost, stoneMaterials:home.stoneCost});
  advance(world, 40);
  assert.equal(needs(world).homes, 4);
  assert.equal(allWorkers(world).filter(worker => worker.homeId === home.id).length, 4);
  const loaded = decodeSave(encoded(world));
  assert.ok(loaded);
  assert.equal(needs(loaded.world).homes, 4);
  removeBuilding(loaded.world, home.id);
  assert.equal(needs(loaded.world).homes, 0);
});

test('fish fingers invite the sixth wave and workers turn fleece into clothes after reloading', () => {
  const world = createWorld({ villageLife: true });
  while (world.train.trips < 5) {
    for (const worker of allWorkers(world)) {
      worker.settled = worker.seenFlowers = true;
      worker.lastPlay = worker.lastMeal = worker.lastDrink = world.time;
    }
    const next = world.train.trips + 1;
    until(world, () => world.train.trips === next, 80);
  }
  for (const worker of allWorkers(world)) {
    worker.settled = worker.seenFlowers = true;
    worker.lastPlay = worker.lastMeal = worker.lastDrink = world.time;
  }
  advance(world, 35);
  assert.equal(world.train.trips, 5);
  assert.equal(world.train.phase, 'away');
  assert.ok(!availableBuildings(world).includes('clothier'));
  for (const worker of allWorkers(world)) worker.lastFingers = world.time;
  until(world, () => world.train.trips === 6, 80);
  assert.equal(activeWorkers(world).length, 18);
  assert.ok(availableBuildings(world).includes('clothier'));
  for(const [kind,x,y] of [['sheep-pasture',4,15],['shepherd-house',5,15],['clothier',6,16]] as const) {
    const building=placeBuilding(world,{x,y},kind)!;
    Object.assign(building,{built:true,progress:1,materials:building.cost,stoneMaterials:building.stoneCost});
    if (kind === 'sheep-pasture') building.crop = 'growing';
  }
  until(world, () => allWorkers(world).some(w => w.phase === 'wool-return' && w.cargo === 'wool'), 60);
  const restored = decodeSave(encoded(world));
  assert.ok(restored);
  until(restored.world, () => allWorkers(restored.world).every(w => w.clothed), 500);
  assert.ok(restored.world.buildings.every(b => b.wool >= b.reservedWool && b.clothes >= b.reservedClothes));
});

test('version-four saves retain lakes and housing when clothing fields are added', () => {
  const world=juiceVillage();
  const old=JSON.parse(encoded(world));
  old.version=4;
  old.world.lakes = world.lakes.slice(0,5);
  for (const b of old.world.buildings) for (const key of ['wool','reservedWool','clothes','reservedClothes']) delete b[key];
  const restored = decodeSave(JSON.stringify(old))!.world;
  assert.deepEqual(restored.lakes.slice(0,5),old.world.lakes);
  assert.deepEqual({...restored,lakes:world.lakes},world);
});

test('a crowded version-five village keeps its fishing spot and gains two separate lakes', () => {
  const world = createWorld({ villageLife: true });
  world.lakes = [{x:4,y:8}, {x:5,y:8}];
  until(world, () => world.train.trips === 1);
  const hut = placeBuilding(world, {x:6,y:8}, 'fishing-hut')!;
  Object.assign(hut, {built:true, progress:1, materials:hut.cost});
  until(world, () => activeWorkers(world).some(worker => worker.phase === 'fishing'));
  const fisherIndex = allWorkers(world).findIndex(worker => worker.phase === 'fishing');
  const shore = allWorkers(world)[fisherIndex].job!.shore!;
  for (let x=0;x<world.size;x++) for (let y=0;y<world.size;y++) {
    if (isEmpty(world,{x,y})) placeBuilding(world,{x,y},'house');
  }

  const old = JSON.parse(encoded(world));
  old.version = 5;
  const save = decodeSave(JSON.stringify(old));
  assert.ok(save);
  const upgraded = save.world;
  assert.equal(upgraded.size, world.size+4);
  const translate = ({x,y}:{x:number,y:number}) => ({x:x+4,y:y+4});
  assert.deepEqual(upgraded.lakes.slice(0,world.lakes.length),world.lakes.map(translate));
  assert.deepEqual(allWorkers(upgraded)[fisherIndex].job!.shore,translate(shore));
  assert.equal(upgraded.buildings.length,world.buildings.length);

  const groups = new Set(upgraded.lakes.map(tile => `${tile.x},${tile.y}`));
  let lakes = 0;
  while (groups.size) {
    lakes++;
    const pending = [groups.values().next().value!];
    while (pending.length) {
      const key = pending.pop()!;
      if (!groups.delete(key)) continue;
      const [x,y] = key.split(',').map(Number);
      pending.push(`${x+1},${y}`,`${x-1},${y}`,`${x},${y+1}`,`${x},${y-1}`);
    }
  }
  assert.equal(lakes,3);
  assert.deepEqual(decodeSave(encoded(upgraded))!.world.lakes,upgraded.lakes);
  until(upgraded, () => upgraded.buildings.find(b => b.id === hut.id)!.fish > 0);
});
