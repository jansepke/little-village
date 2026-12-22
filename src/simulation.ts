import { railLength, RAIL_OFFSET } from './railway';
/** Game rules use plain serializable data, independent of Phaser and animation. */
export interface Point { x: number; y: number }
export type BuildingKind = 'woodcutter' | 'house' | 'farm' | 'bakery' | 'playground' | 'quarry' | 'orchard' | 'press' | 'garden' | 'fishing-hut' | 'fish-kitchen' | 'large-house' | 'sheep-pasture' | 'shepherd-house' | 'clothier';
export type Resource = 'wood' | 'wheat' | 'bread' | 'stone' | 'apples' | 'juice' | 'fish' | 'wool';
export interface Tree { id: number; tile: Point; regrow: number; reservedBy: number | null }
export interface Building {
  id: number; tile: Point; kind: BuildingKind; built: boolean; progress: number;
  wood: number; reservedWood: number; capacity: number; cost: number; materials: number;
  wheat: number; reservedWheat: number; bread: number; reservedBread: number;
  stone: number; reservedStone: number; stoneCost: number; stoneMaterials: number;
  apples: number; reservedApples: number; juice: number; reservedJuice: number;
  fish: number; reservedFish: number; fingers: number; reservedFingers: number;
  wool: number; reservedWool: number; clothes: number; reservedClothes: number;
  crop: 'empty' | 'growing' | 'ripe'; growth: number;
}
export interface GoodsTransfer { sourceId: number; amount: number; collected: number; resource?: Resource }
export interface Job {
  id: number; kind: 'build' | 'gather' | 'sow' | 'harvest' | 'bake' | 'supply' | 'move-in' | 'eat' | 'play' | 'mine' | 'pick' | 'press' | 'juice-supply' | 'drink' | 'visit-garden' | 'fish' | 'cook-fish' | 'eat-fingers' | 'shear' | 'sew' | 'get-clothes'; buildingId: number; treeId: number | null;
  transfers: GoodsTransfer[]; mountainId?: number; shore?: Point; pastureId?: number;
}
export type Phase = 'idle' | 'walking-home' | 'resting' | 'leaving-home' | 'to-site' | 'building' | 'to-tree' | 'chopping' | 'to-hut' | 'to-source' | 'collecting' | 'to-deliver' | 'to-work' | 'sowing' | 'harvesting' | 'baking' | 'moving-in' | 'eating' | 'playing' | 'to-mountain' | 'stone-return' | 'mining' | 'picking' | 'pressing' | 'drinking' | 'admiring-flowers' | 'to-shore' | 'fishing' | 'fish-return' | 'cooking-fish' | 'eating-fingers' | 'to-pasture' | 'shearing' | 'wool-return' | 'sewing' | 'getting-clothes';
export interface Worker { position: Point; route: Point[]; job: Job | null; phase: Phase; elapsed: number; carried: number; homeId: number | null; settled: boolean; lastMeal: number | null; lastPlay: number | null; lastDrink: number | null; cargo: Resource | null; seenFlowers?: boolean; lastFingers?: number; clothed?: boolean }
export interface World {
  size: number; time: number; nextId: number; buildings: Building[]; trees: Tree[]; mountains: { id: number; tile: Point; variant: number }[]; station: Point;
  lakes: Point[];
  salvage?: Partial<Record<Resource, number>>;
  queue: Job[]; worker: Worker; residents: Worker[]; villageLife: boolean; train: Train; delivered: number;
  harvestedWheat: number; bakedBread: number; deliveredBread: number; eatenBread: number; minedStone: number; pickedApples: number; pressedJuice: number; drunkJuice: number;
}
export interface Train { phase: 'arriving' | 'stopped' | 'departing' | 'away' | 'announced'; elapsed: number; trips: number; happySeconds: number }
export const RULES = {
  maxTrainTrips: 6, woolCapacity: 8, clothesCapacity: 8, fleeceSeconds: 16, shearSeconds: 3, sewSeconds: 4, fishCapacity: 8, fingersCapacity: 8, fishSeconds: 4, cookFishSeconds: 4,
  walkSpeed: 1.65, buildSeconds: 3.5, chopSeconds: 2.6, collectSeconds: .7,
  regrowSeconds: 12, bundle: 2, capacity: 12, houseCost: 4,
  farmCost: 4, bakeryCost: 4, sowSeconds: 1.5, growSeconds: 12, harvestSeconds: 2,
  harvestYield: 4, wheatCapacity: 8, bakeSeconds: 3, flourBatch: 2, breadBatch: 2,
  breadCapacity: 8, homeBreadCapacity: 2, playgroundCost: 4,
  stoneCapacity: 12, mineSeconds: 3, fruitSeconds: 18, pickSeconds: 2, appleCapacity: 8, pressSeconds: 3, juiceCapacity: 8, homeJuiceCapacity: 2, drinkInterval: 90, drinkGrace: 140, trainSpeed: 2,
  mealInterval: 90, mealGrace: 140, playInterval: 160, needSeconds: 2, welcomeSeconds: 8, trainSeconds: 4, announcementSeconds: 6,
};
export const BUILDINGS: Record<BuildingKind, { name: string; cost: number; stoneCost?: number; icon: string }> = {
  woodcutter: { name: 'Woodcutter', cost: 0, icon: '🪵' },
  house: { name: 'House', cost: RULES.houseCost, icon: '🏠' },
  farm: { name: 'Farm', cost: RULES.farmCost, icon: '🌾' },
  bakery: { name: 'Bakery', cost: RULES.bakeryCost, icon: '🍞' },
  playground: { name: 'Playground', cost: RULES.playgroundCost, icon: '🛝' },
  quarry: { name: 'Quarry', cost: 4, icon: '🪨' },
  orchard: { name: 'Apple orchard', cost: 4, stoneCost: 2, icon: '🍎' },
  'fishing-hut': { name: 'Fishing hut', cost: 4, icon: '🎣' },
  'fish-kitchen': { name: 'Fish kitchen', cost: 4, stoneCost: 2, icon: '🍽️' },
  'large-house': { name: 'Large house', cost: 6, stoneCost: 2, icon: '🏠' },
  'sheep-pasture': { name: 'Sheep pasture', cost: 4, icon: '🐑' },
  'shepherd-house': { name: 'Shepherd’s house', cost: 4, icon: '🧶' },
  clothier: { name: 'Clothing workshop', cost: 4, stoneCost: 2, icon: '👕' },
  garden: { name: 'Flower garden', cost: 4, icon: '🌷' },
  press: { name: 'Juice press', cost: 4, stoneCost: 4, icon: '🧃' },
};

export function housingCapacity(kind: BuildingKind): number {
  return kind === 'large-house' ? 4 : kind === 'house' ? 2 : 0;
}

function newWorker(position: Point): Worker {
  return { position: { ...position }, route: [], job: null, phase: 'idle', elapsed: 0, carried: 0,
    homeId: null, settled: false, lastMeal: null, lastPlay: null, lastDrink: null, cargo: null };
}
/** The primary worker stays separate so snapshots have no shared object references. */
export const allWorkers = (world: World): Worker[] => [world.worker, ...world.residents];
export const activeWorkers = (world: World): Worker[] => world.villageLife && world.train.trips === 0 ? [] : allWorkers(world);
export const stationTile = (world: World): Point => world.station;
export const EXTRA_TREES = [[2,11],[1,15],[3,14],[6,15],[8,14],[10,2],[12,3],[15,2],[14,6],[12,10],[16,13],[17,15],[13,16],[9,11]];
export function expandMap(world: World) {
  if (world.size >= 19) return;
  world.size = 19;
  world.station = { x: 9, y: 18 };
  for (const [x, y] of EXTRA_TREES) if (isEmpty(world, { x, y })) world.trees.push({ id: world.nextId++, tile: { x, y }, regrow: 0, reservedBy: null });
}
/** Choose terrain once, then keep its positions in the save. Active tree jobs survive upgrades. */
export function addRockyTerrain(world: World, random = Math.random) {
  const protectedTrees = new Set([...world.queue, ...allWorkers(world).flatMap(w => w.job ? [w.job] : [])].map(j => j.treeId));
  world.trees = world.trees.filter((t, i) => i < 20 || t.reservedBy !== null || protectedTrees.has(t.id));
  const middle = Math.floor(world.size / 2);
  const candidates = Array.from({length: world.size}, (_, x) => ({x, y: world.size - 1})).sort((a,b) => Math.abs(a.x-middle)-Math.abs(b.x-middle));
  // Pick once: subsequent building placement must never move the station.
  world.station = candidates.find(p => !world.buildings.some(b => same(b.tile,p)) && !world.trees.some(t => same(t.tile,p))) ?? world.station;
  for (const [x,y] of [[2,10],[11,4],[14,8],[15,13]]) {
    for (const [dx,dy] of [[0,0],[1,0],[0,1]]) {
      const tile = {x:x+dx+Math.floor(random()*2), y:y+dy};
      if (isEmpty(world,tile)) world.mountains.push({id:world.nextId++,tile,variant:Math.floor(random()*3)});
    }
  }
}
export function createWorld(options: { villageLife?: boolean; size?: 9 | 19 } = {}): World {
  const trees = [[1, 1], [2, 1], [1, 2], [6, 1], [7, 2], [7, 3], [1, 6], [2, 7], [6, 7], [7, 6]];
  const world: World = {
    size: 9, lakes: [], mountains: [], station: {x:4,y:8}, time: 0, nextId: 20, buildings: [], delivered: 0, queue: [], residents: [], villageLife: options.villageLife ?? false,
    train: { phase: 'arriving', elapsed: 0, trips: 0, happySeconds: 0 },
    harvestedWheat: 0, bakedBread: 0, deliveredBread: 0, eatenBread: 0, minedStone: 0, pickedApples: 0, pressedJuice: 0, drunkJuice: 0,
    trees: trees.map(([x, y], id) => ({ id, tile: { x, y }, regrow: 0, reservedBy: null })),
    worker: newWorker(options.villageLife ? { x: 4, y: 9 } : { x: 4, y: 5 }),
  };
  if (options.size !== 9) { expandMap(world); addRockyTerrain(world); if (world.villageLife) addLakes(world, Math.random()); }
  if (options.villageLife) world.worker.position = { x: world.station.x, y: world.size };
  return world;
}

export function isEmpty(world: World, tile: Point): boolean {
  return Number.isInteger(tile.x) && Number.isInteger(tile.y) && tile.x >= 0 && tile.y >= 0 && tile.x < world.size && tile.y < world.size
    && !(world.villageLife && same(tile, stationTile(world)))
    && !isWater(world, tile) && !world.mountains.some(m => same(m.tile, tile)) && !world.buildings.some(b => same(b.tile, tile)) && !world.trees.some(t => same(t.tile, tile));
}

export const isWater = (world: World, tile: Point) => world.lakes.some(water => same(water, tile));

/** Keep the bank walkable. Only edges between two water tiles are submerged. */
export function walkableEdge(world: World, a: Point, b: Point): boolean {
  const x = Math.floor(Math.min(a.x, b.x)), y = Math.floor(Math.min(a.y, b.y));
  return a.x === b.x
    ? !(isWater(world, {x,y}) && isWater(world, {x:x-1,y}))
    : !(isWater(world, {x,y}) && isWater(world, {x,y:y-1}));
}

const neighbours = ({x,y}: Point) => [{x:x+1,y}, {x:x-1,y}, {x,y:y+1}, {x,y:y-1}];
const pointKey = ({x,y}: Point) => `${x},${y}`;

const lakeShapes = [
  [[0,0],[1,0],[2,0],[0,1],[1,1]],
  [[0,0],[1,0],[0,1],[1,1]],
  [[0,0],[1,0]],
  [[0,0]],
];

// Old saves contain one connected lake or no water at all.
export function addLakes(world: World, variation = 0) {
  const anchors = [{x:4,y:8}, {x:12,y:14}, {x:13,y:4}];
  const routes = allWorkers(world).map(worker => [worker.position, ...worker.route]);
  const candidates: Point[] = [];
  for (let x=1; x<world.size-1; x++) for (let y=1; y<world.size-1; y++) candidates.push({x,y});
  let lakeCount = world.lakes.length ? 1 : 0;
  for (; lakeCount < anchors.length; lakeCount++) {
    const anchor = anchors[lakeCount];
    const ordered = [...candidates].sort((a,b) => distance(a,anchor)-distance(b,anchor));
    const nearby = ordered.splice(0,7);
    const shift = Math.floor(variation * nearby.length);
    ordered.unshift(...nearby.slice(shift), ...nearby.slice(0,shift));
    const existing = world.lakes;
    let placed = false;
    for (const shape of lakeShapes) {
      for (const origin of ordered) {
        const tiles = shape.map(([x,y]) => ({x:origin.x+x,y:origin.y+y}));
        if (!tiles.every(tile => tile.x < world.size-1 && tile.y < world.size-1 && isEmpty(world,tile)
          && !existing.some(water => Math.abs(water.x-tile.x) <= 1 && Math.abs(water.y-tile.y) <= 1))) continue;
        if (!tiles.some(tile => neighbours(tile).some(bank => isEmpty(world,bank) && !tiles.some(t => same(t,bank))))) continue;
        world.lakes = [...existing,...tiles];
        placed = routes.every(route => route.every((point,i) => i
          ? walkableEdge(world,route[i-1],point)
          : !Number.isInteger(point.x) || !Number.isInteger(point.y) || neighbours(point).some(next => walkableEdge(world,point,next))));
        if (placed) break;
        world.lakes = existing;
      }
      if (placed) break;
    }
    if (!placed) break;
  }
  if (lakeCount === anchors.length) return;

  // Add countryside behind the village so the old railway edges stay aligned.
  const extra = 4;
  const translate = (point: Point) => ({x:point.x+extra,y:point.y+extra});
  world.size += extra;
  world.station = translate(world.station);
  world.lakes = world.lakes.map(translate);
  for (const item of [...world.buildings,...world.trees,...world.mountains]) item.tile = translate(item.tile);
  for (const worker of allWorkers(world)) {
    worker.position = translate(worker.position);
    worker.route = worker.route.map(translate);
  }
  for (const job of [...world.queue, ...allWorkers(world).flatMap(worker => worker.job ? [worker.job] : [])]) {
    if (job.shore) job.shore = translate(job.shore);
  }
  for (let i=0; i<anchors.length-lakeCount; i++) {
    for (const x of [1,2]) for (const y of [1+i*3,2+i*3]) world.lakes.push({x,y});
  }
}

function landRoute(world: World, from: Point, to: Point): Point[] {
  const direct = edgeRoute(from,to);
  if (direct.every((point,i) => walkableEdge(world,i ? direct[i-1] : from,point))) return direct;
  const queue = [from];
  const parent = new Map<string, Point | null>([[pointKey(from),null]]);
  for(let i=0;i<queue.length;i++) {
    const current=queue[i];
    if(same(current,to)) {
      const route: Point[] = [];
      for(let point=to; !same(point,from); point=parent.get(pointKey(point))!) route.push(point);
      return route.reverse();
    }
    for (const next of neighbours(current)) {
      const key=pointKey(next);
      if(next.x<0 || next.y<0 || next.x>world.size || next.y>world.size || parent.has(key) || !walkableEdge(world,current,next)) continue;
      parent.set(key,current);
      queue.push(next);
    }
  }
  throw new Error('No walking route to shore or building');
}

function fishingShore(world: World, from: Point): Point | undefined {
  const options = world.lakes.flatMap(tile => [
    [{x:tile.x,y:tile.y}, {x:tile.x+1,y:tile.y}],
    [{x:tile.x,y:tile.y}, {x:tile.x,y:tile.y+1}],
    [{x:tile.x+1,y:tile.y}, {x:tile.x+1,y:tile.y+1}],
    [{x:tile.x,y:tile.y+1}, {x:tile.x+1,y:tile.y+1}],
  ].filter(([a,b]) => walkableEdge(world,a,b)).flat());
  return options.sort((a,b) => distance(from,a)-distance(from,b))[0];
}

export function placeBuilding(world: World, tile: Point, kind: BuildingKind): Building | null {
  if (!isEmpty(world, tile)) return null;
  const building: Building = {
    id: world.nextId++, tile: { ...tile }, kind, built: false, progress: 0,
    wood: 0, reservedWood: 0, capacity: kind === 'woodcutter' ? RULES.capacity : 0,
    cost: BUILDINGS[kind].cost, materials: 0,
    wool: 0, reservedWool: 0, clothes: 0, reservedClothes: 0,
    fish: 0, reservedFish: 0, fingers: 0, reservedFingers: 0,
    wheat: 0, reservedWheat: 0, bread: 0, reservedBread: 0, crop: 'empty', growth: 0, stone: 0, reservedStone: 0, stoneCost: BUILDINGS[kind].stoneCost ?? 0, stoneMaterials: 0, apples: 0, reservedApples: 0, juice: 0, reservedJuice: 0,
  };
  world.buildings.push(building);
  // Unfunded sites stay out of the ready queue and never prevent gathering wood.
  if (building.cost === 0) world.queue.push({ id: world.nextId++, kind: 'build', buildingId: building.id, treeId: null, transfers: [] });
  return building;
}
export const placeHut = (world: World, tile: Point) => placeBuilding(world, tile, 'woodcutter');
export const placeHouse = (world: World, tile: Point) => placeBuilding(world, tile, 'house');

function same(a: Point, b: Point) { return a.x === b.x && a.y === b.y; }
function distance(a: Point, b: Point) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
export function nearestCorner(from: Point, tile: Point): Point {
  return [{ x: tile.x, y: tile.y }, { x: tile.x + 1, y: tile.y }, { x: tile.x, y: tile.y + 1 }, { x: tile.x + 1, y: tile.y + 1 }]
    .sort((a, b) => distance(from, a) - distance(from, b))[0];
}

/** Routes follow the shared tile-edge lattice, never crossing a tile centre. */
export function edgeRoute(from: Point, to: Point): Point[] {
  const route: Point[] = [];
  let { x, y } = from;
  while (x !== to.x) { x += Math.sign(to.x - x); route.push({ x, y }); }
  while (y !== to.y) { y += Math.sign(to.y - y); route.push({ x, y }); }
  return route;
}

function travel(world: World, worker: Worker, tile: Point, phase: Phase, exact = false) {
  // An errand can interrupt a walk home between two corners.
  const nextCorner = !Number.isInteger(worker.position.x) || !Number.isInteger(worker.position.y) ? worker.route[0] : undefined;
  const start = nextCorner ?? worker.position;
  worker.route = [...(nextCorner ? [nextCorner] : []), ...landRoute(world, start, exact ? tile : nearestCorner(start, tile))];
  worker.phase = phase;
  worker.elapsed = 0;
}

export function availableWood(world: World): number {
  return world.buildings.filter(b => b.built && b.kind === 'woodcutter')
    .reduce((sum, b) => sum + b.wood - b.reservedWood, 0);
}

function availableResource(world: World, resource: 'wood' | 'stone'): number {
  const key = reservationKey(resource);
  return world.buildings.filter(b => b.built && b.kind === (resource === 'wood' ? 'woodcutter' : 'quarry')).reduce((sum, b) => sum + b[resource] - b[key], 0);
}
const reservationKey = (resource: Resource) => ({ wood: 'reservedWood', wheat: 'reservedWheat', bread: 'reservedBread', stone: 'reservedStone', apples: 'reservedApples', juice: 'reservedJuice', fish: 'reservedFish', wool: 'reservedWool' } as const)[resource];
export function carriedResource(world: World, worker = world.worker): Resource {
  return worker.cargo ?? (worker.job?.kind === 'bake' ? 'wheat' : worker.job?.kind === 'supply' ? 'bread' : worker.job?.kind === 'press' ? 'apples' : worker.job?.kind === 'juice-supply' ? 'juice' : 'wood');
}
export const constructionReady = (b: Building) => b.materials >= b.cost && b.stoneMaterials >= b.stoneCost;

function reserveGoods(world: World, target: Building, resource: Resource, amountNeeded: number): GoodsTransfer[] | null {
  let needed = amountNeeded;
  const key = reservationKey(resource);
  const producer: BuildingKind = ({ wood: 'woodcutter', wheat: 'farm', bread: 'bakery', stone: 'quarry', apples: 'orchard', juice: 'press', fish: 'fishing-hut', wool: 'shepherd-house' } as const)[resource];
  const sources = world.buildings.filter(b => b.built && b.kind === producer && b[resource] > b[key])
    .sort((a, b) => distance(target.tile, a.tile) - distance(target.tile, b.tile) || a.id - b.id);
  if (sources.reduce((sum, b) => sum + b[resource] - b[key], 0) < needed) return null;
  const transfers: GoodsTransfer[] = [];
  for (const source of sources) {
    const amount = Math.min(needed, source[resource] - source[key]);
    if (amount > 0) { source[key] += amount; transfers.push({ sourceId: source.id, amount, collected: 0, resource }); needed -= amount; }
    if (needed === 0) break;
  }
  return transfers;
}

/** Remove a site or building and release every job that depended on it. */
export function removeBuilding(world: World, id: number): boolean {
  const removed = world.buildings.find(building => building.id === id);
  if (!removed) return false;
  const affected = (job: Job) => job.buildingId === id || job.pastureId === id || job.transfers.some(transfer => transfer.sourceId === id);
  const salvage = (resource: Resource, amount: number) => {
    if (!amount) return;
    world.salvage ??= {};
    world.salvage[resource] = (world.salvage[resource] ?? 0) + amount;
  };
  const cancel = (job: Job) => {
    for (const transfer of job.transfers) {
      const source = world.buildings.find(building => building.id === transfer.sourceId)!;
      const resource = transfer.resource ?? (job.kind === 'bake' ? 'wheat' : job.kind === 'supply' ? 'bread' : 'wood');
      source[reservationKey(resource)] -= transfer.amount - transfer.collected;
    }
    const target = world.buildings.find(building => building.id === job.buildingId)!;
    if (job.kind === 'eat') target.reservedBread--;
    if (job.kind === 'drink') target.reservedJuice--;
    if (job.kind === 'eat-fingers') target.reservedFingers--;
    if (job.kind === 'get-clothes') target.reservedClothes--;
    const tree = world.trees.find(tree => tree.id === job.treeId && tree.reservedBy === job.id);
    if (tree) tree.reservedBy = null;
  };
  world.queue = world.queue.filter(job => {
    if (!affected(job)) return true;
    cancel(job);
    return false;
  });
  for (const worker of allWorkers(world)) {
    if (worker.job && affected(worker.job)) {
      cancel(worker.job);
      const resource = carriedResource(world, worker);
      // A chopped bundle counts as produced when it reaches storage, or is salvaged here.
      if (worker.job.kind === 'gather') world.delivered += worker.carried;
      salvage(resource, worker.carried);
      stopAtEdge(worker);
    }
    if (worker.homeId === id) {
      worker.homeId = null;
      worker.settled = false;
      if (!worker.job) stopAtEdge(worker);
    }
  }
  if (!removed.built) {
    salvage('wood', removed.materials);
    salvage('stone', removed.stoneMaterials);
  }
  world.buildings = world.buildings.filter(building => building.id !== id);
  if (removed.built && removed.kind === 'playground' && !world.buildings.some(b => b.kind === 'playground' && b.built)) {
    for (const worker of allWorkers(world)) worker.lastPlay = null;
  }
  if (removed.built && removed.kind === 'garden' && !world.buildings.some(b => b.kind === 'garden' && b.built)) {
    for (const worker of allWorkers(world)) worker.seenFlowers = false;
  }
  return true;
}

function stopAtEdge(worker: Worker) {
  const next = worker.route[0];
  worker.route = next && (!Number.isInteger(worker.position.x) || !Number.isInteger(worker.position.y)) ? [next] : [];
  complete(worker);
}

function storeSalvagedGoods(world: World) {
  if (!world.salvage || !Object.values(world.salvage).some(amount => amount > 0)) return;
  const busy = new Set([...world.queue, ...allWorkers(world).flatMap(worker => worker.job ? [worker.job] : [])]
    .filter(job => !personal(job)).map(job => job.buildingId));
  for (const building of world.buildings) {
    if (!building.built || busy.has(building.id)) continue;
    const stores = building.kind === 'woodcutter' ? { wood: building.capacity }
      : building.kind === 'quarry' ? { stone: RULES.stoneCapacity }
      : building.kind === 'farm' ? { wheat: RULES.wheatCapacity }
      : building.kind === 'bakery' ? { bread: RULES.breadCapacity }
      : building.kind === 'orchard' ? { apples: RULES.appleCapacity }
      : building.kind === 'press' ? { juice: RULES.juiceCapacity }
      : building.kind === 'fishing-hut' ? { fish: RULES.fishCapacity }
      : building.kind === 'shepherd-house' ? { wool: RULES.woolCapacity } : {};
    for (const [resource, capacity] of Object.entries(stores) as [Resource, number][]) {
      const amount = Math.min(world.salvage[resource] ?? 0, Math.max(0, capacity - building[resource]));
      if (amount > 0) {
        building[resource] += amount;
        world.salvage[resource]! -= amount;
      }
    }
  }
}

function offerJobs(world: World) {
  const olderSiteNeeds = { wood: false, stone: false };
  const working = allWorkers(world).filter(w => w.job && !personal(w.job));
  const claimedPastures = new Set([...world.queue, ...working.map(w => w.job!)].map(job => job.pastureId));
  for (const building of world.buildings) {
    const workers = working.filter(w => w.job!.buildingId === building.id);
    const queued = world.queue.filter(job => job.buildingId === building.id);
    if (!building.built) {
      const jobs = [...queued, ...workers.map(w => w.job!)];
      if (constructionReady(building)) {
        if (!jobs.length) world.queue.push({ id: world.nextId++, kind: 'build', buildingId: building.id, treeId: null, transfers: [] });
        continue;
      }
      for (const resource of ['wood', 'stone'] as const) {
        const missing = resource === 'wood' ? building.cost - building.materials : building.stoneCost - building.stoneMaterials;
        // Count cargo separately from stock reservations. Old saves can have both resources in one job.
        let incoming = workers.reduce((sum, worker) => sum + (carriedResource(world, worker) === resource ? worker.carried : 0), 0);
        incoming += jobs.flatMap(job => job.transfers).reduce((sum, transfer) =>
          sum + ((transfer.resource ?? 'wood') === resource ? transfer.amount - transfer.collected : 0), 0);
        if (missing > 0 && incoming === 0 && !olderSiteNeeds[resource]) {
          const amount = Math.min(missing, availableResource(world, resource));
          if (amount > 0) {
            const transfers = reserveGoods(world, building, resource, amount)!;
            world.queue.push({ id: world.nextId++, kind: 'build', buildingId: building.id, treeId: null, transfers });
            incoming += amount;
          }
        }
        if (incoming < missing) olderSiteNeeds[resource] = true;
      }
      continue;
    }
    if (workers.length || queued.length) continue;
    if (building.kind === 'woodcutter' && building.wood < building.capacity) {
      const tree = world.trees.filter(t => t.regrow === 0 && t.reservedBy === null)
        .sort((a, b) => distance(building.tile, a.tile) - distance(building.tile, b.tile) || a.id - b.id)[0];
      if (!tree) continue;
      const job: Job = { id: world.nextId++, kind: 'gather', buildingId: building.id, treeId: tree.id, transfers: [] };
      tree.reservedBy = job.id;
      world.queue.push(job);
    } else if (building.kind === 'quarry' && building.stone < RULES.stoneCapacity) {
      const mountain = [...world.mountains].sort((a,b) => distance(building.tile,a.tile)-distance(building.tile,b.tile))[0];
      if (mountain) world.queue.push({ id: world.nextId++, kind: 'mine', buildingId: building.id, treeId: null, mountainId: mountain.id, transfers: [] });
    } else if (building.kind === 'shepherd-house' && building.wool < RULES.woolCapacity) {
      const pasture = world.buildings.filter(b => b.built && b.kind === 'sheep-pasture' && b.crop === 'ripe' && !claimedPastures.has(b.id))
        .sort((a,b) => distance(a.tile, building.tile) - distance(b.tile, building.tile))[0];
      if (pasture) {
        claimedPastures.add(pasture.id);
        world.queue.push({ id: world.nextId++, kind: 'shear', buildingId: building.id, pastureId: pasture.id, treeId: null, transfers: [] });
      }
    } else if (building.kind === 'clothier' && building.clothes + 2 <= RULES.clothesCapacity) {
      const transfers = reserveGoods(world, building, 'wool', Math.max(0, 2 - building.wool));
      if (transfers) world.queue.push({ id: world.nextId++, kind: 'sew', buildingId: building.id, treeId: null, transfers });
    } else if (building.kind === 'fishing-hut' && building.fish < RULES.fishCapacity) {
      const shore = fishingShore(world, building.tile);
      if (shore) world.queue.push({ id: world.nextId++, kind: 'fish', buildingId: building.id, treeId: null, shore, transfers: [] });
    } else if (building.kind === 'fish-kitchen' && building.fingers + 2 <= RULES.fingersCapacity) {
      const fish = reserveGoods(world, building, 'fish', Math.max(0, 2 - building.fish));
      if (!fish) continue;
      const wheat = reserveGoods(world, building, 'wheat', Math.max(0, 2 - building.wheat));
      if (wheat) world.queue.push({ id: world.nextId++, kind: 'cook-fish', buildingId: building.id, treeId: null, transfers: [...fish,...wheat] });
      else for (const transfer of fish) world.buildings.find(b => b.id === transfer.sourceId)!.reservedFish -= transfer.amount;
    } else if (building.kind === 'orchard' && building.apples < RULES.appleCapacity && building.crop === 'ripe') {
      world.queue.push({ id: world.nextId++, kind: 'pick', buildingId: building.id, treeId: null, transfers: [] });
    } else if (building.kind === 'press' && building.juice + 2 <= RULES.juiceCapacity) {
      const transfers = reserveGoods(world, building, 'apples', 2 - building.apples);
      if (transfers) world.queue.push({ id: world.nextId++, kind: 'press', buildingId: building.id, treeId: null, transfers });
    } else if (building.kind === 'farm') {
      if (building.wheat >= RULES.wheatCapacity) continue;
      if (building.crop === 'empty' || building.crop === 'ripe') {
        world.queue.push({ id: world.nextId++, kind: building.crop === 'empty' ? 'sow' : 'harvest', buildingId: building.id, treeId: null, transfers: [] });
      }
    } else if (building.kind === 'bakery' && building.bread + RULES.breadBatch <= RULES.breadCapacity) {
      const transfers = reserveGoods(world, building, 'wheat', RULES.flourBatch - building.wheat);
      if (transfers) world.queue.push({ id: world.nextId++, kind: 'bake', buildingId: building.id, treeId: null, transfers });
    } else if (housingCapacity(building.kind)) {
      const bread = (!world.villageLife || world.train.trips >= 2) && building.bread < RULES.homeBreadCapacity ? reserveGoods(world, building, 'bread', Math.min(2, RULES.homeBreadCapacity - building.bread)) : null;
      if (bread) world.queue.push({ id: world.nextId++, kind: 'supply', buildingId: building.id, treeId: null, transfers: bread });
      else if (world.train.trips >= 3 && building.juice < RULES.homeJuiceCapacity) {
        const juice = reserveGoods(world, building, 'juice', Math.min(2, RULES.homeJuiceCapacity - building.juice));
        if (juice) world.queue.push({ id: world.nextId++, kind: 'juice-supply', buildingId: building.id, treeId: null, transfers: juice });
      }
    }
  }
}

function complete(worker: Worker) {
  worker.job = null; worker.phase = 'idle'; worker.elapsed = 0; worker.carried = 0; worker.cargo = null;
}

function nextSource(world: World, worker: Worker) {
  const transfer = worker.job!.transfers.find(t => t.collected < t.amount);
  if (transfer) travel(world, worker, world.buildings.find(b => b.id === transfer.sourceId)!.tile, 'to-source');
  else travel(world, worker, world.buildings.find(b => b.id === worker.job!.buildingId)!.tile, worker.job!.kind === 'build' ? 'to-site' : 'to-work');
}

function move(worker: Worker, seconds: number): boolean {
  let remaining = RULES.walkSpeed * seconds;
  while (worker.route.length > 0) {
    const next = worker.route[0];
    const length = distance(worker.position, next);
    if (length <= remaining) {
      worker.position = { ...next }; worker.route.shift(); remaining -= length;
    } else {
      worker.position.x += Math.sign(next.x - worker.position.x) * remaining;
      worker.position.y += Math.sign(next.y - worker.position.y) * remaining;
      break;
    }
  }
  return worker.route.length === 0;
}

/** Advance in bounded steps; frame stalls never produce unstable movement. */
export function advance(world: World, seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Simulation time must be finite and nonnegative.');
  let remaining = seconds;
  while (remaining > 0) { const step = Math.min(remaining, 0.05); tick(world, step); remaining -= step; }
}

function tick(world: World, dt: number) {
  world.time += dt;
  for (const tree of world.trees) tree.regrow = Math.max(0, tree.regrow - dt);
  for (const building of world.buildings) {
    if (building.built && building.crop === 'growing') {
      const duration = building.kind === 'orchard' ? RULES.fruitSeconds : building.kind === 'sheep-pasture' ? RULES.fleeceSeconds : RULES.growSeconds;
      building.growth = Math.min(duration, building.growth + dt);
      if (building.growth >= duration) building.crop = 'ripe';
    }
  }
  if (world.villageLife) advanceTrain(world, dt);
  storeSalvagedGoods(world);
  offerJobs(world);
  for (const worker of activeWorkers(world)) tickWorker(world, worker, dt);
}

export const homeDoorSeconds = .35;

function restAtHome(world: World, worker: Worker, dt: number) {
  if (!world.villageLife || !worker.settled) return;
  const home = world.buildings.find(b => b.id === worker.homeId && b.built && housingCapacity(b.kind));
  if (!home || worker.phase === 'resting') return;
  if (worker.phase !== 'walking-home') {
    worker.route = landRoute(world, worker.position, { x: home.tile.x + 1, y: home.tile.y + 1 });
    worker.phase = 'walking-home';
    worker.elapsed = 0;
  }
  if (move(worker, dt)) {
    worker.elapsed += dt;
    if (worker.elapsed >= homeDoorSeconds) worker.phase = 'resting';
  }
}

function tickWorker(world: World, worker: Worker, dt: number) {
  if (worker.phase === 'idle' && worker.route.length && !move(worker, dt)) return;
  if (worker.phase === 'leaving-home') {
    worker.elapsed += dt;
    if (worker.elapsed < homeDoorSeconds) return;
  }
  if (worker.job === null || worker.phase === 'leaving-home') {
    const job = worker.job ?? (world.villageLife ? personalJob(world, worker) : null) ?? world.queue.shift();
    if (!job) { restAtHome(world, worker, dt); return; }
    worker.job = job;
    if (worker.phase === 'resting') {
      worker.phase = 'leaving-home';
      worker.elapsed = 0;
      return;
    }
    if (personal(job)) travel(world, worker, world.buildings.find(b => b.id === job.buildingId)!.tile, 'to-work');
    else if (job.kind === 'gather') travel(world, worker, world.trees.find(t => t.id === job.treeId)!.tile, 'to-tree');
    else if (job.kind === 'mine' && job.mountainId !== undefined) travel(world, worker, world.mountains.find(m => m.id === job.mountainId)!.tile, 'to-mountain');
    else if (job.kind === 'fish' && job.shore) travel(world, worker, job.shore, 'to-shore', true);
    else if (job.kind === 'shear') travel(world, worker, world.buildings.find(b => b.id === job.pastureId)!.tile, 'to-pasture');
    else nextSource(world, worker);
  }
  const building = world.buildings.find(b => b.id === worker.job!.buildingId)!;
  switch (worker.phase) {
    case 'to-pasture':
      if (move(worker, dt)) { worker.phase = 'shearing'; worker.elapsed = 0; }
      break;
    case 'shearing':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.shearSeconds) {
        const pasture = world.buildings.find(b => b.id === worker.job!.pastureId)!;
        pasture.crop = 'growing';
        pasture.growth = 0;
        worker.carried = Math.min(2, RULES.woolCapacity - building.wool);
        worker.cargo = 'wool';
        travel(world, worker, building.tile, 'wool-return');
      }
      break;
    case 'wool-return':
      if (move(worker, dt)) { building.wool += worker.carried; complete(worker); }
      break;
    case 'sewing':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.sewSeconds) {
        building.wool -= 2;
        building.clothes += 2;
        complete(worker);
      }
      break;
    case 'to-shore':
      if (move(worker,dt)) { worker.phase = 'fishing'; worker.elapsed = 0; }
      break;
    case 'fishing':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.fishSeconds) {
        worker.carried = Math.min(2, RULES.fishCapacity - building.fish);
        worker.cargo = 'fish';
        travel(world, worker, building.tile, 'fish-return');
      }
      break;
    case 'fish-return':
      if (move(worker,dt)) { building.fish += worker.carried; complete(worker); }
      break;
    case 'cooking-fish':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.cookFishSeconds) {
        building.fish -= 2;
        building.wheat -= 2;
        building.fingers += 2;
        complete(worker);
      }
      break;
    case 'to-mountain': if (move(worker, dt)) { worker.phase = 'mining'; worker.elapsed = 0; } break;
    case 'stone-return':
      if (move(worker, dt)) { building.stone += worker.carried; complete(worker); }
      break;
    case 'to-source': if (move(worker, dt)) { worker.phase = 'collecting'; worker.elapsed = 0; } break;
    case 'collecting':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.collectSeconds) {
        const transfer = worker.job!.transfers.find(t => t.collected < t.amount)!;
        const source = world.buildings.find(b => b.id === transfer.sourceId)!;
        const amount = Math.min(RULES.bundle, transfer.amount - transfer.collected);
        const resource = transfer.resource ?? carriedResource(world, worker);
        worker.cargo = resource;
        source[resource] -= amount; source[reservationKey(resource)] -= amount; transfer.collected += amount;
        worker.carried = amount;
        travel(world, worker, building.tile, 'to-deliver');
      }
      break;
    case 'to-deliver':
      if (move(worker, dt)) {
        if (worker.job!.kind === 'build') {
          if (carriedResource(world, worker) === 'stone') building.stoneMaterials += worker.carried;
          else building.materials += worker.carried;
        }
        else {
          const resource = carriedResource(world, worker);
          building[resource] += worker.carried;
          if (resource === 'bread') world.deliveredBread += worker.carried;
        }
        worker.carried = 0; worker.cargo = null;
        const deliveryFinished = worker.job!.transfers.every(t => t.collected >= t.amount);
        if (deliveryFinished && (worker.job!.kind === 'supply' || worker.job!.kind === 'juice-supply' || worker.job!.kind === 'build' && !constructionReady(building))) complete(worker);
        else nextSource(world, worker);
      }
      break;
    case 'to-work':
      if (move(worker, dt)) {
        worker.elapsed = 0;
        worker.phase = worker.job!.kind === 'sow' ? 'sowing' : worker.job!.kind === 'harvest' ? 'harvesting' : worker.job!.kind === 'move-in' ? 'moving-in' : worker.job!.kind === 'eat' ? 'eating' : worker.job!.kind === 'play' ? 'playing' : worker.job!.kind === 'visit-garden' ? 'admiring-flowers' : worker.job!.kind === 'drink' ? 'drinking' : worker.job!.kind === 'mine' ? 'mining' : worker.job!.kind === 'pick' ? 'picking' : worker.job!.kind === 'press' ? 'pressing' : worker.job!.kind === 'cook-fish' ? 'cooking-fish' : worker.job!.kind === 'eat-fingers' ? 'eating-fingers' : worker.job!.kind === 'sew' ? 'sewing' : worker.job!.kind === 'get-clothes' ? 'getting-clothes' : 'baking';
      }
      break;
    case 'getting-clothes': case 'eating-fingers': case 'admiring-flowers': case 'moving-in': case 'eating': case 'playing': case 'drinking':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.needSeconds) {
        if (worker.phase === 'moving-in') worker.settled = true;
        if (worker.phase === 'eating') { building.bread--; building.reservedBread--; worker.lastMeal = world.time; world.eatenBread++; }
        if (worker.phase === 'drinking') { building.juice--; building.reservedJuice--; worker.lastDrink = world.time; world.drunkJuice++; }
        if (worker.phase === 'playing') worker.lastPlay = world.time;
        if (worker.phase === 'admiring-flowers') worker.seenFlowers = true;
        if (worker.phase === 'getting-clothes') { building.clothes--; building.reservedClothes--; worker.clothed = true; }
        if (worker.phase === 'eating-fingers') { building.fingers--; building.reservedFingers--; worker.lastFingers = world.time; }
        complete(worker);
      }
      break;
    case 'sowing':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.sowSeconds) { building.crop = 'growing'; building.growth = 0; complete(worker); }
      break;
    case 'harvesting':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.harvestSeconds) {
        const harvest = Math.min(RULES.harvestYield, RULES.wheatCapacity - building.wheat);
        building.wheat += harvest; world.harvestedWheat += harvest;
        building.crop = 'empty'; building.growth = 0; complete(worker);
      }
      break;
    case 'mining': case 'picking': case 'pressing':
      worker.elapsed += dt;
      if (worker.phase === 'mining' && worker.elapsed >= RULES.mineSeconds) {
        const amount = Math.min(2, RULES.stoneCapacity - building.stone);
        world.minedStone += amount;
        worker.carried = amount; worker.cargo = 'stone';
        travel(world, worker, building.tile, 'stone-return');
      } else if (worker.phase === 'picking' && worker.elapsed >= RULES.pickSeconds) {
        const amount = Math.min(4, RULES.appleCapacity - building.apples);
        building.apples += amount; world.pickedApples += amount;
        building.crop = 'growing'; building.growth = 0; complete(worker);
      } else if (worker.phase === 'pressing' && worker.elapsed >= RULES.pressSeconds) {
        building.apples -= 2; building.juice += 2; world.pressedJuice += 2; complete(worker);
      }
      break;
    case 'baking':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.bakeSeconds) {
        building.wheat -= RULES.flourBatch; building.bread += RULES.breadBatch;
        world.bakedBread += RULES.breadBatch; complete(worker);
      }
      break;
    case 'to-site': if (move(worker, dt)) { worker.phase = 'building'; worker.elapsed = 0; } break;
    case 'building':
      worker.elapsed += dt;
      building.progress = Math.min(1, worker.elapsed / RULES.buildSeconds);
      if (building.progress >= 1) { building.built = true; if (building.kind === 'orchard' || building.kind === 'sheep-pasture') { building.crop = 'growing'; building.growth = 0; } complete(worker); }
      break;
    case 'to-tree': if (move(worker, dt)) { worker.phase = 'chopping'; worker.elapsed = 0; } break;
    case 'chopping':
      worker.elapsed += dt;
      if (worker.elapsed >= RULES.chopSeconds) {
        const tree = world.trees.find(t => t.id === worker.job!.treeId)!;
        tree.regrow = RULES.regrowSeconds; tree.reservedBy = null;
        worker.carried = Math.min(RULES.bundle, building.capacity - building.wood); worker.cargo = 'wood';
        travel(world, worker, building.tile, 'to-hut');
      }
      break;
    case 'to-hut':
      if (move(worker, dt)) { building.wood += worker.carried; world.delivered += worker.carried; complete(worker); }
      break;
  }
}

export function constructionStatus(world: World, building: Building): string {
  if (building.progress > 0) return 'Building';
  const active = allWorkers(world).find(w => w.job?.buildingId === building.id && !personal(w.job));
  const job = active?.job ?? world.queue.find(j => j.buildingId === building.id);
  if (job?.transfers.length) return active ? 'Bringing wood' : 'Wood reserved';
  return building.stoneCost > building.stoneMaterials ? 'Waiting for stone' : building.cost > building.materials ? 'Waiting for wood' : 'Waiting for a worker';
}

export function workerDescription(world: World, worker = world.worker): [string, string] {
  const resource = carriedResource(world, worker);
  const item = resource === 'wood' ? 'logs' : resource === 'wheat' ? 'sacks of wheat' : 'loaves';
  switch (worker.phase) {
    case 'moving-in': return ['Moving into a home', 'A little place to call their own.'];
    case 'eating': return ['Enjoying some bread', 'A warm loaf and a little rest.'];
    case 'playing': return ['Visiting the playground', 'Time for a little fun between jobs.'];
    case 'to-mountain': return ['Walking to a rocky hill', 'Finding stone for the village.'];
    case 'stone-return': return ['Bringing stone to the quarry', 'Carrying stone along the paths.'];
    case 'to-source': return [resource === 'wood' ? 'Fetching building wood' : resource === 'wheat' ? 'Fetching wheat' : 'Collecting bread for home', 'Walking to collect the next little bundle.'];
    case 'collecting': return ['Collecting ' + item, 'Taking only what this task needs.'];
    case 'to-deliver': return [resource === 'wood' ? 'Bringing wood to the site' : resource === 'wheat' ? 'Bringing wheat to the bakery' : 'Bringing bread home', worker.carried + ' ' + item + ', carried along the paths.'];
    case 'to-work': return worker.job?.kind === 'move-in' ? ['Walking to a new home', 'Two neighbours can share each house.'] : worker.job?.kind === 'eat' ? ['Heading for some bread', 'A little meal before the next job.'] : worker.job?.kind === 'play' ? ['Off to the playground', 'A little fun between jobs.'] : ['Walking to work', 'Off to the next village task.'];
    case 'sowing': return ['Sowing wheat', 'Planting the next little harvest.'];
    case 'harvesting': return ['Harvesting wheat', 'Gathering golden wheat for the bakery.'];
    case 'baking': return ['Baking bread', 'Wheat goes in, warm loaves come out.'];
    case 'to-site': return ['On the way to build', 'Walking along the meadow paths.'];
    case 'building': return ['Building a ' + BUILDINGS[world.buildings.find(b => b.id === worker.job?.buildingId)!.kind].name.toLowerCase(), 'A few careful taps, and a little roof.'];
    case 'to-tree': return ['Off to gather wood', 'Finding a tree for the next bundle.'];
    case 'chopping': return ['Gathering wood', 'The trees will grow back again.'];
    case 'to-hut': return ['Bringing wood home', worker.carried + ' logs, carried back to the hut.'];
    default: {
      if (world.buildings.length === 0) return ['Ready to help', 'Place a woodcutter to gather your first logs.'];
      if (world.buildings.some(b => !b.built && b.cost > b.materials) && availableWood(world) < RULES.houseCost) {
        return ['Waiting for building wood', 'A woodcutter can gather the missing logs.'];
      }
      return ['Taking a little rest', 'Ready when the village needs more work.'];
    }
  }
}


const personal = (job: Job) => ['move-in', 'eat', 'play', 'drink', 'visit-garden', 'eat-fingers', 'get-clothes'].includes(job.kind);
/** Personal errands start only between jobs; ingredients are reserved before walking. */
function personalJob(world: World, worker: Worker): Job | null {
  let target: Building | undefined;
  let kind: Job['kind'] = 'move-in';
  if (worker.homeId === null) {
    target = world.buildings.find(b => b.built && housingCapacity(b.kind) && allWorkers(world).filter(w => w.homeId === b.id).length < housingCapacity(b.kind));
    if (target) worker.homeId = target.id;
  } else if (!worker.settled) target = world.buildings.find(b => b.id === worker.homeId);
  if (!target && world.train.trips >= 2 && (worker.lastMeal === null || world.time - worker.lastMeal >= RULES.mealInterval)) {
    kind = 'eat';
    // Unhoused newcomers can eat at the bakery while waiting for a home.
    target = world.buildings.find(b => b.built && b.id === worker.homeId && b.bread > b.reservedBread)
      ?? world.buildings.find(b => b.built && b.kind === 'bakery' && b.bread > b.reservedBread);
    if (target) target.reservedBread++;
  }
  if (!target && world.train.trips >= 3 && (worker.lastDrink === null || world.time - worker.lastDrink >= RULES.drinkInterval)) {
    kind = 'drink';
    target = world.buildings.find(b => b.built && b.id === worker.homeId && b.juice > b.reservedJuice)
      ?? world.buildings.find(b => b.built && b.kind === 'press' && b.juice > b.reservedJuice);
    if (target) target.reservedJuice++;
  }
  if (!target && (worker.lastPlay === null || world.time - worker.lastPlay >= RULES.playInterval)) {
    kind = 'play';
    target = world.buildings.find(b => b.built && b.kind === 'playground');
  }
  if (!target && world.train.trips >= 4 && !worker.seenFlowers) {
    kind = 'visit-garden';
    target = world.buildings.find(b => b.built && b.kind === 'garden');
  }
  if (!target && world.train.trips >= 5 && (worker.lastFingers === undefined || world.time - worker.lastFingers >= RULES.mealInterval)) {
    kind = 'eat-fingers';
    target = world.buildings.find(b => b.built && b.kind === 'fish-kitchen' && b.fingers > b.reservedFingers);
    if (target) target.reservedFingers++;
  }
  if (!target && world.train.trips >= 6 && !worker.clothed) {
    kind = 'get-clothes';
    target = world.buildings.find(b => b.built && b.kind === 'clothier' && b.clothes > b.reservedClothes);
    if (target) target.reservedClothes++;
  }
  return target ? { id: world.nextId++, kind, buildingId: target.id, treeId: null, transfers: [] } : null;
}

export function fishMeals(world: World): number {
  return activeWorkers(world).filter(worker => worker.lastFingers !== undefined && world.time - worker.lastFingers < RULES.mealGrace).length;
}

export function flowerVisits(world: World): number {
  return activeWorkers(world).filter(worker => worker.seenFlowers).length;
}

export function needs(world: World) {
  const workers = activeWorkers(world);
  return {
    total: workers.length,
    homes: workers.filter(w => w.settled).length,
    bread: workers.filter(w => w.lastMeal !== null && world.time - w.lastMeal < RULES.mealGrace).length,
    play: workers.filter(w => w.lastPlay !== null).length,
    juice: workers.filter(w => w.lastDrink !== null && world.time - w.lastDrink < RULES.drinkGrace).length,
    breadRequired: world.train.trips >= 2,
    juiceRequired: world.train.trips >= 3,
  };
}
/** Include the production chain for each active need, plus construction materials. */
export function availableBuildings(world: World): BuildingKind[] {
  const buildings: BuildingKind[] = ['woodcutter', 'house', 'playground'];
  const n=needs(world);
  if(n.breadRequired) buildings.push('farm','bakery');
  if(n.juiceRequired) buildings.push('quarry','orchard','press');
  if (world.train.trips >= 4) buildings.push('garden', 'large-house');
  if (world.train.trips >= 5) buildings.push('fishing-hut', 'fish-kitchen');
  if (world.train.trips >= 6) buildings.push('sheep-pasture', 'shepherd-house', 'clothier');
  return buildings;
}
function advanceTrain(world: World, dt: number) {
  const train = world.train;
  train.elapsed += dt;
  if (train.phase === 'away' && train.trips >= 1 && train.trips < RULES.maxTrainTrips) {
    const n = needs(world);
    train.happySeconds = n.total > 0 && n.homes === n.total && n.play === n.total && (!n.breadRequired || n.bread === n.total) && (!n.juiceRequired || n.juice === n.total) && (train.trips < 4 || flowerVisits(world) === n.total) && (train.trips < 5 || fishMeals(world) === n.total) ? train.happySeconds + dt : 0;
    if (train.happySeconds >= RULES.welcomeSeconds) { train.phase = 'announced'; train.elapsed = 0; }
  } else if (train.phase === 'announced' && train.elapsed >= RULES.announcementSeconds) {
    train.phase = 'arriving'; train.elapsed = 0;
  } else if (train.phase === 'arriving' && train.elapsed >= trainArrivalSeconds(world)) {
    const count = train.trips === 0 ? 2 : 3;
    for (let i = 0; i < count; i++) world.residents.push(newWorker({ x: world.station.x + (i % 2), y: world.station.y + 1 }));
    train.trips++; train.happySeconds = 0; train.phase = 'stopped'; train.elapsed = 0;
  } else if (train.phase === 'stopped' && train.elapsed >= 3) {
    train.phase = 'departing'; train.elapsed = 0;
  } else if (train.phase === 'departing' && train.elapsed >= trainDepartureSeconds(world)) {
    train.phase = 'away'; train.elapsed = 0;
  }
}

export const trainStop = (world: World) => world.station.x + .5 - RAIL_OFFSET;
export const trainArrivalSeconds = (world: World) => world.size === 9 ? RULES.trainSeconds : (railLength(world.size) - trainStop(world) + 3) / RULES.trainSpeed;
export const trainDepartureSeconds = (world: World) => Math.max(RULES.trainSeconds, (trainStop(world) + 3) / RULES.trainSpeed);
