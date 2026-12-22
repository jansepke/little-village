import { housingCapacity, BUILDINGS, addLake, addRockyTerrain, expandMap, trainArrivalSeconds, trainDepartureSeconds, RULES, type World, type Job, type Worker } from './simulation';

export const SAVE_KEY = 'little-village.autosave';
export const SAVE_VERSION = 5;
export interface SavedGame {
  world: World;
  paused: boolean;
  view: { zoom: number; pan: { x: number; y: number } };
}
interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }
const record = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown): v is number => number(v) && v >= 0;
const integer = (v: unknown): v is number => positive(v) && Number.isInteger(v);
const nullableId = (v: unknown) => v === null || integer(v);
const kinds = ['build', 'gather', 'sow', 'harvest', 'bake', 'supply', 'move-in', 'eat', 'play', 'mine', 'pick', 'press', 'juice-supply', 'drink', 'visit-garden', 'fish', 'cook-fish', 'eat-fingers', 'shear', 'sew', 'get-clothes'];
const phases = ['idle', 'walking-home', 'resting', 'leaving-home', 'to-site', 'building', 'to-tree', 'chopping', 'to-hut', 'to-source', 'collecting', 'to-deliver', 'to-work', 'sowing', 'harvesting', 'baking', 'moving-in', 'eating', 'playing', 'mining', 'to-mountain', 'stone-return', 'picking', 'pressing', 'drinking', 'admiring-flowers', 'to-shore', 'fishing', 'fish-return', 'cooking-fish', 'eating-fingers', 'to-pasture', 'shearing', 'wool-return', 'sewing', 'getting-clothes'];

/** Validate both shape and references before the renderer or simulation sees a save. */
function validWorld(value: unknown): value is World {
  if (!record(value) || ![9, 13, 19, 23].includes(value.size) || value.villageLife !== true || !integer(value.nextId)) return false;
  const w = value;
  if (!['time', 'delivered', 'harvestedWheat', 'bakedBread', 'deliveredBread', 'eatenBread', 'minedStone', 'pickedApples', 'pressedJuice', 'drunkJuice'].every(k => positive(w[k]))) return false;
  if (!Array.isArray(w.buildings) || w.buildings.length > w.size * w.size || !Array.isArray(w.trees) || w.trees.length > w.size * w.size
    || !Array.isArray(w.queue) || w.queue.length > 2 * w.size * w.size || !Array.isArray(w.residents) || w.residents.length > RULES.maxTrainTrips * 3 - 1) return false;
  if (w.salvage !== undefined && (!record(w.salvage) || !Object.entries(w.salvage).every(([key, amount]) => ['wood','stone','wheat','bread','apples','juice','fish','wool'].includes(key) && integer(amount)))) return false;
  const point = (p: unknown, tile = false): boolean => record(p) && positive(p.x) && positive(p.y)
    && p.x <= (tile ? w.size - 1 : w.size) && p.y <= (tile ? w.size - 1 : w.size) && (tile ? Number.isInteger(p.x) && Number.isInteger(p.y) : Number.isInteger(p.x) || Number.isInteger(p.y));
  if (!Array.isArray(w.lakes) || w.lakes.length > 5 || !w.lakes.every(tile => point(tile,true))) return false;
  if (!point(w.station, true) || !Array.isArray(w.mountains) || w.mountains.length > w.size*w.size || !w.mountains.every(m => record(m) && integer(m.id) && point(m.tile,true) && integer(m.variant) && m.variant < 3)) return false;
  if (!w.buildings.every(b => record(b) && integer(b.id) && point(b.tile, true) && Object.hasOwn(BUILDINGS, b.kind)
    && typeof b.built === 'boolean' && positive(b.progress) && b.progress <= 1
    && ['wood', 'reservedWood', 'capacity', 'cost', 'materials', 'wheat', 'reservedWheat', 'bread', 'reservedBread', 'stone', 'reservedStone', 'stoneCost', 'stoneMaterials', 'apples', 'reservedApples', 'juice', 'reservedJuice', 'fish', 'reservedFish', 'fingers', 'reservedFingers', 'wool', 'reservedWool', 'clothes', 'reservedClothes'].every(k => integer(b[k]))
    && b.reservedWool <= b.wool && b.reservedClothes <= b.clothes && b.reservedFish <= b.fish && b.reservedFingers <= b.fingers
    && b.materials <= b.cost && b.reservedWood <= b.wood && b.reservedWheat <= b.wheat && b.reservedBread <= b.bread && b.stoneMaterials <= b.stoneCost && b.reservedStone <= b.stone && b.reservedApples <= b.apples && b.reservedJuice <= b.juice
    && ['empty', 'growing', 'ripe'].includes(b.crop) && positive(b.growth))) return false;
  if (!w.trees.every(t => record(t) && integer(t.id) && point(t.tile, true) && positive(t.regrow) && nullableId(t.reservedBy))) return false;
  const buildingIds = new Set(w.buildings.map(b => b.id));
  const treeIds = new Set(w.trees.map(t => t.id));
  const job = (j: unknown): j is Job => record(j) && integer(j.id) && kinds.includes(j.kind)
    && (j.kind !== 'fish' || point(j.shore,true) && w.lakes.some((tile: World["lakes"][number]) => j.shore.x >= tile.x && j.shore.x <= tile.x+1 && j.shore.y >= tile.y && j.shore.y <= tile.y+1)) && buildingIds.has(j.buildingId)
    && (j.kind !== 'shear' || w.buildings.some((b: World['buildings'][number]) => b.id === j.pastureId && b.kind === 'sheep-pasture' && b.built))
    && (j.mountainId === undefined || w.mountains.some((m: World['mountains'][number]) => m.id === j.mountainId)) && nullableId(j.treeId) && (j.kind !== 'gather' || treeIds.has(j.treeId)) && Array.isArray(j.transfers) && j.transfers.length <= w.size * w.size
    && j.transfers.every(t => record(t) && buildingIds.has(t.sourceId) && integer(t.amount) && t.amount > 0 && integer(t.collected) && t.collected <= t.amount && (t.resource === undefined || ['wood','wheat','bread','stone','apples','juice','fish','wool'].includes(t.resource)));
  const worker = (v: unknown): v is Worker => record(v) && point(v.position) && Array.isArray(v.route) && v.route.length <= w.size * 2 + 12
    && v.route.every(p => point(p, true) || record(p) && integer(p.x) && integer(p.y) && p.x <= w.size && p.y <= w.size)
    && (v.cargo === null || ['wood','wheat','bread','stone','apples','juice','fish','wool'].includes(v.cargo))
    && (v.clothed === undefined || typeof v.clothed === 'boolean')
    && (v.lastFingers === undefined || positive(v.lastFingers))
    && (v.lastDrink === null || positive(v.lastDrink))
    && phases.includes(v.phase) && positive(v.elapsed) && integer(v.carried) && nullableId(v.homeId)
    && (v.homeId === null || w.buildings.some((b: World['buildings'][number]) => b.id === v.homeId && housingCapacity(b.kind) > 0 && b.built))
    && (v.seenFlowers === undefined || typeof v.seenFlowers === 'boolean')
    && typeof v.settled === 'boolean' && (v.lastMeal === null || positive(v.lastMeal)) && (v.lastPlay === null || positive(v.lastPlay))
    && (v.job === null ? (v.phase === 'idle' || v.settled && v.homeId !== null && ['walking-home', 'resting'].includes(v.phase)) && v.carried === 0 : job(v.job) && v.phase !== 'idle');
  if (!worker(w.worker) || !w.residents.every(worker) || !w.queue.every(job)) return false;
  const workers: Worker[] = [w.worker, ...w.residents];
  const jobs: Job[] = [...w.queue, ...workers.flatMap(p => p.job ? [p.job] : [])];
  const ids = [...w.mountains.map(m => m.id), ...w.trees.map(t => t.id), ...w.buildings.map(b => b.id), ...jobs.map(j => j.id)];
  if (new Set(ids).size !== ids.length || ids.some(id => id >= w.nextId)) return false;
  const tiles = [...w.buildings, ...w.trees, ...w.mountains, ...(w.villageLife ? [{tile:w.station}] : [])].map(b => `${b.tile.x},${b.tile.y}`);
  tiles.push(...w.lakes.map(tile => `${tile.x},${tile.y}`));
  if (new Set(tiles).size !== tiles.length) return false;
  if (w.trees.some(t => t.reservedBy !== null && !jobs.some(j => j.id === t.reservedBy && j.kind === 'gather' && j.treeId === t.id))) return false;
  const train = w.train;
  return record(train) && ['arriving', 'stopped', 'departing', 'away', 'announced'].includes(train.phase)
    && positive(train.elapsed) && positive(train.happySeconds) && integer(train.trips) && train.trips <= RULES.maxTrainTrips
    && w.residents.length === (train.trips === 0 ? 0 : train.trips * 3 - 1);
}

export function decodeSave(raw: string): SavedGame | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (!record(data)) return null;
    const view = data.view;
    if (!record(view) || !number(view.zoom) || !record(view.pan) || !number(view.pan.x) || !number(view.pan.y)) return null;
    const legacyVersion = data.version;
    if ([1,2,3,4].includes(data.version)) {
      const w = data.world;
      if (!record(w) || !Array.isArray(w.buildings)) return null;
      for (const building of w.buildings) Object.assign(building, {wool:0,reservedWool:0,clothes:0,reservedClothes:0});
    }
    if ([1,2,3].includes(data.version)) {
      const w = data.world;
      if (!record(w) || !Array.isArray(w.buildings)) return null;
      w.lakes = [];
      for (const building of w.buildings) Object.assign(building, {fish:0,reservedFish:0,fingers:0,reservedFingers:0});
    }
    if (data.version === 1) {
      if (view.zoom < .7 || view.zoom > 1.8) return null;
      // Expand the old meadow in place: retain buildings, people, IDs and in-flight goods.
      const w = data.world;
      if (!record(w) || w.size !== 9 || !Array.isArray(w.buildings) || !Array.isArray(w.residents) || !Array.isArray(w.queue) || !record(w.worker)) return null;
      for (const b of w.buildings) Object.assign(b, { stone: 0, reservedStone: 0, stoneCost: 0, stoneMaterials: 0, apples: 0, reservedApples: 0, juice: 0, reservedJuice: 0 });
      for (const worker of [w.worker, ...w.residents]) {
        worker.lastDrink = null;
        worker.cargo = worker.carried ? worker.job?.kind === 'bake' ? 'wheat' : worker.job?.kind === 'supply' ? 'bread' : 'wood' : null;
      }
      Object.assign(w, { minedStone: 0, pickedApples: 0, pressedJuice: 0, drunkJuice: 0 });
      Object.assign(w, {mountains:[], station:{x:4,y:8}});
      // Validate before adding terrain, so damaged legacy data cannot slip through migration.
      if (!validWorld(w)) return null;
      expandMap(w);
      data.view.pan.y -= 220;
      data.view.zoom = Math.min(4.5, data.view.zoom * 1.8);
      data.version = 2;
    }
    if (data.version === 2) {
      const w = data.world;
      if (!record(w)) return null;
      Object.assign(w, {mountains:[], station:{x:4,y:w.size-1}});
      if (!validWorld(w)) return null;
      if (w.size === 9) expandMap(w);
      addRockyTerrain(w);
      if (w.train.trips === 0) w.worker.position = {x:w.station.x,y:w.size};
      if (w.train.phase === 'arriving') w.train.elapsed *= trainArrivalSeconds(w) / RULES.trainSeconds;
      if (w.train.phase === 'departing') {
        const oldDuration = legacyVersion === 1 ? RULES.trainSeconds : (2*(w.size-1.4)+Math.PI*1.4/2-(4.5-.67)+3)/RULES.trainSpeed;
        w.train.elapsed *= trainDepartureSeconds(w)/oldDuration;
      }
      data.version = 3;
    }
    if (data.version === 3) {
      const w = data.world;
      if (!validWorld(w)) return null;
      const previousSize = w.size;
      const arrival = trainArrivalSeconds(w), departure = trainDepartureSeconds(w);
      addLake(w);
      if (w.size !== previousSize) {
        view.pan.y += 22 * (w.size - previousSize);
        if (w.train.phase === 'arriving') w.train.elapsed *= trainArrivalSeconds(w) / arrival;
        if (w.train.phase === 'departing') w.train.elapsed *= trainDepartureSeconds(w) / departure;
      }
      data.version = 4;
    }
    if (data.version === 4) data.version = SAVE_VERSION;
    if (data.version !== SAVE_VERSION || !validWorld(data.world) || typeof data.paused !== 'boolean') return null;
    if (view.zoom < .7 || view.zoom > 4.5) return null;
    return { world: data.world, paused: data.paused, view: { zoom: view.zoom, pan: { x: view.pan.x, y: view.pan.y } } };
  } catch { return null; }
}

export function encodeSave(state: SavedGame): string {
  return JSON.stringify({ version: SAVE_VERSION, ...state });
}

export class LocalSave {
  warning: string | null = null;
  private blocked = false;
  constructor(private storage: () => StoragePort) {}

  load(): SavedGame | null {
    try {
      const raw = this.storage().getItem(SAVE_KEY);
      if (raw === null) return null;
      const saved = decodeSave(raw);
      if (!saved) {
        // Preserve damaged or newer-version data until the player chooses Start fresh.
        this.blocked = true;
        this.warning = 'Saved village could not be loaded. Import a save or start fresh to replace it.';
      }
      return saved;
    } catch {
      this.warning = 'Autosave is unavailable in this browser.';
      return null;
    }
  }

  save(state: SavedGame, replace = false): boolean {
    if (this.blocked && !replace) return false;
    try {
      this.storage().setItem(SAVE_KEY, encodeSave(state));
      this.blocked = false;
      this.warning = null;
      return true;
    } catch {
      this.warning = 'Autosave is unavailable. Keep this tab open to keep playing.';
      return false;
    }
  }
}
