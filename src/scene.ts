import Phaser from 'phaser';
import { HUT_ORIGIN_Y, makeArt } from './art';
import { decodeSave, encodeSave, LocalSave, type SavedGame } from './save';
import { railLength, railSample } from './railway';
import { housingCapacity, fishMeals, isWater, walkableEdge, flowerVisits, removeBuilding, homeDoorSeconds, activeWorkers, allWorkers, needs, stationTile, trainStop, trainArrivalSeconds, trainDepartureSeconds, advance, availableBuildings, BUILDINGS, carriedResource, createWorld, isEmpty, placeBuilding, RULES, type BuildingKind, type Point, type World } from './simulation';

const TW = 88, TH = 44;
const project = (p: Point) => new Phaser.Math.Vector2((p.x - p.y) * TW / 2, (p.x + p.y) * TH / 2);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class VillageScene extends Phaser.Scene {
  world: World = createWorld({ villageLife: true });
  private scenery: Phaser.GameObjects.GameObject[] = [];
  private terrain!: Phaser.GameObjects.Graphics;
  private highlight!: Phaser.GameObjects.Graphics;
  private people: { person: Phaser.GameObjects.Image; cargo: Phaser.GameObjects.Image; fishMeal: Phaser.GameObjects.Image; tool: Phaser.GameObjects.Image; activity: Phaser.GameObjects.Text; heart: Phaser.GameObjects.Image }[] = [];
  private train: Phaser.GameObjects.Image[] = [];
  private trees = new Map<number, Phaser.GameObjects.Image>();
  private mountains = new Map<number, Phaser.GameObjects.Image>();
  private trunks = new Map<number, Phaser.GameObjects.Image>();
  private buildings = new Map<number, Phaser.GameObjects.Image>();
  private badges = new Map<number, Phaser.GameObjects.Text>();
  private progress = new Map<number, Phaser.GameObjects.Graphics>();
  private clouds: Phaser.GameObjects.Graphics[] = [];
  private buildMode: BuildingKind | null = null;
  private hover: Point | null = null;
  private selected: number | null = null;
  private paused = false;
  private userZoom = 1;
  private pan = { x: 0, y: 0 };
  private drag: { x: number; y: number; panX: number; panY: number; moved: boolean } | null = null;
  private uiElapsed = 0;
  private saveElapsed = 0;
  private autosave = new LocalSave(() => window.localStorage);
  constructor() { super('village'); }

  create() {
    const saved = this.autosave.load();
    if (saved) {
      this.world = saved.world; this.paused = saved.paused;
      this.userZoom = saved.view.zoom; this.pan = saved.view.pan;
    }
    makeArt(this);
    this.terrain = this.add.graphics().setDepth(-1000);
    this.highlight = this.add.graphics().setDepth(1000);
    this.drawTerrain();
    this.train = ['engine', 'carriage'].map(texture => this.add.image(0, 0, `${texture}-down`).setOrigin(.5, HUT_ORIGIN_Y).setScale(.5));
    this.scale.on('resize', () => this.fitCamera());
    this.fitCamera();
    this.input.mouse?.disableContextMenu();
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.pointerMove(pointer));
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown() || pointer.middleButtonDown() || (!this.buildMode && pointer.leftButtonDown())) {
        this.drag = { x: pointer.x, y: pointer.y, panX: this.pan.x, panY: this.pan.y, moved: false };
      }
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const wasDrag = this.drag?.moved; this.drag = null;
      if (!pointer.leftButtonReleased() || wasDrag) return;
      const tile = this.pointerTile(pointer);
      if (!tile) return;
      if (this.buildMode) {
        const hut = placeBuilding(this.world, tile, this.buildMode);
        if (hut) { this.selected = hut.id; this.setBuildMode(null); this.syncBuildings(); this.updateUI(); this.saveGame(); }
      } else { this.selected = this.world.buildings.find(h => h.tile.x === tile.x && h.tile.y === tile.y)?.id ?? null; this.updateUI(); }
      this.drawHighlight();
    });
    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => this.zoom(dy < 0 ? .12 : -.12));
    this.input.keyboard?.on('keydown-ESC', () => this.setBuildMode(null));
    const onPauseShortcut = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.defaultPrevented || event.isComposing
        || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || document.querySelector('dialog[open]')) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable
        || target.closest('input, textarea, select, [role="textbox"], button:focus-visible:not(#pause)'))) return;
      event.preventDefault();
      if (!event.repeat) this.togglePause();
    };
    window.addEventListener('keydown', onPauseShortcut);
    for (const kind of Object.keys(BUILDINGS) as BuildingKind[]) {
      $(kind === 'woodcutter' ? 'build-hut' : `build-${kind}`).onclick = () => this.setBuildMode(this.buildMode === kind ? null : kind);
    }
    $('pause').onclick = () => this.togglePause();
    $('zoom-in').onclick = () => this.zoom(.4);
    $('zoom-out').onclick = () => this.zoom(-.4);
    $('fit').onclick = () => { this.userZoom = 1; this.pan = { x: 0, y: 0 }; this.fitCamera(); };
    this.bindSaveFiles();
    const dialog = $<HTMLDialogElement>('restart-dialog');
    $('restart').onclick = () => { if (dialog.open) return; dialog.showModal(); };
    $('cancel-restart').onclick = () => dialog.close();
    $('confirm-restart').onclick = () => { dialog.close(); this.reset(); };
    $('remove-building').onclick = () => {
      const id = this.selected;
      if (id === null || this.buildMode || !removeBuilding(this.world, id)) return;
      this.drag = null;
      for (const map of [this.buildings, this.badges, this.progress]) {
        map.get(id)?.destroy();
        map.delete(id);
      }
      this.selected = null;
      this.drawHighlight();
      this.updateUI();
      this.saveGame();
    };
    dialog.addEventListener('close', () => { this.drag = null; });
    // Exposes only a read-only snapshot to the local browser console for inspection.
    Object.defineProperty(window, 'littleVillage', { configurable: true, value: { snapshot: () => structuredClone(this.world) } });
    this.syncBuildings();
    this.setBuildMode(null);
    this.syncPauseButton();
    this.updateUI();
    this.showSaveWarning();
    const onPageHide = () => this.saveGame();
    const onVisibility = () => { if (document.visibilityState === 'hidden') this.saveGame(); };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', onPauseShortcut);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  private bindSaveFiles() {
    const dialog = $<HTMLDialogElement>('saves-dialog');
    const picker = $<HTMLInputElement>('save-file');
    const status = $('save-file-status');
    const confirm = $<HTMLButtonElement>('confirm-import');
    let pending: SavedGame | null = null;
    let selection = 0;
    const showStatus = (message: string) => {
      status.textContent = message;
      status.hidden = !message;
    };

    $('open-saves').onclick = () => {
      if (!dialog.open) dialog.showModal();
    };
    dialog.onclose = () => {
      selection++;
      pending = null;
      confirm.hidden = true;
      showStatus('');
    };
    $('export-save').onclick = () => {
      const file = new Blob([encodeSave(this.currentSave())], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'little-village-save.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    $('choose-save').onclick = () => picker.click();
    picker.onchange = async () => {
      const file = picker.files?.[0];
      picker.value = '';
      if (!file) return;
      const reading = ++selection;
      pending = null;
      confirm.hidden = true;
      showStatus('Reading save…');
      try {
        const saved = decodeSave(await file.text());
        if (reading !== selection || !dialog.open) return;
        if (!saved) {
          showStatus('This file is not a compatible Little Village save.');
          return;
        }
        pending = saved;
        showStatus(`Replace this village with the save from “${file.name}”?`);
        confirm.hidden = false;
      } catch {
        if (reading === selection && dialog.open) showStatus('Could not read the save file.');
      }
    };
    confirm.onclick = () => {
      if (!pending) return;
      if (!this.autosave.save(pending, true)) {
        showStatus('Could not save the imported village in this browser. Your current village is still open.');
        return;
      }
      this.restoreVillage(pending);
      this.saveElapsed = 0;
      this.showSaveWarning();
      dialog.close();
    };
  }

  private currentSave(): SavedGame {
    return { world: this.world, paused: this.paused, view: { zoom: this.userZoom, pan: this.pan } };
  }

  private saveGame(replace = false) {
    this.autosave.save(this.currentSave(), replace);
    this.saveElapsed = 0;
    this.showSaveWarning();
  }

  private showSaveWarning() {
    const warning = $('save-warning');
    warning.textContent = this.autosave.warning ?? '';
    warning.hidden = this.autosave.warning === null;
  }

  private drawTerrain() {
    this.terrain.clear();
    for (const map of [this.trunks,this.trees,this.mountains]) {
      for (const image of map.values()) image.destroy();
      map.clear();
    }
    for (const object of [...this.scenery,...this.clouds]) object.destroy();
    this.scenery = [];
    this.clouds = [];
    this.drawMeadow();
    for (const tree of this.world.trees) {
      const p = project({ x: tree.tile.x + .5, y: tree.tile.y + .5 });
      this.trunks.set(tree.id, this.add.image(p.x, p.y, 'tree-trunk').setOrigin(.5, .85).setScale(.5).setDepth(p.y));
      const image = this.add.image(p.x, p.y, `tree-${tree.id % 3}`).setOrigin(.5, .85).setScale(.5).setDepth(p.y);
      this.trees.set(tree.id, image);
    }
    for (const mountain of this.world.mountains) {
      const p = project({x:mountain.tile.x+.5,y:mountain.tile.y+.5});
      this.mountains.set(mountain.id, this.add.image(p.x,p.y,`mountain-${mountain.variant}`).setOrigin(.5,HUT_ORIGIN_Y).setScale(.5).setDepth(p.y));
    }
    const tile = stationTile(this.world);
    const station = project({ x: tile.x + .5, y: tile.y + .5 });
    this.scenery.push(this.add.image(station.x, station.y, 'station').setOrigin(.5, HUT_ORIGIN_Y).setScale(.5).setDepth(station.y));
  }

  private drawMeadow() {
    const g = this.terrain, n = this.world.size;
    const groundPalettes = {
      grass: [0xb8ce8d, 0xb5ca89, 0xbacf91, 0xb7cd8b],
      meadow: [0xa8c480, 0xaac583, 0xa6c17e, 0xacc785],
      sand: [0xe3ce98, 0xdfc991, 0xe7d19d, 0xe0cb95],
      gravel: [0xc1bcb0, 0xbcb8aa, 0xc5c0b3, 0xbfb9ac],
    };
    const gravelPatches = [
      [.17, .24, .08, .055],
      [.24, .63, .075, .09],
      [.44, .42, .065, .075],
      [.54, .82, .09, .055],
      [.69, .58, .08, .065],
      [.83, .36, .07, .08],
      [.87, .78, .06, .07],
    ];
    const groundAt = (x: number, y: number) => {
      const bank = this.world.lakes.some(tile => Math.abs(tile.x - x) + Math.abs(tile.y - y) === 1);
      const sandPatch = Math.hypot((x / n - .72) / .16, (y / n - .17) / .12);
      const meadow = Math.sin(x * .45 + y * .21) + Math.cos(y * .66 - x * .14);
      const fringe = ((x * 7 + y * 13) % 9) / 40;
      if (bank || sandPatch < 1 - fringe) return 'sand';
      if (gravelPatches.some(([cx, cy, rx, ry]) =>
        Math.hypot((x / n - cx) / rx, (y / n - cy) / ry) < 1 - fringe)) return 'gravel';
      return meadow > .6 ? 'meadow' : 'grass';
    };
    const diamond = [project({ x: 0, y: 0 }), project({ x: n, y: 0 }), project({ x: n, y: n }), project({ x: 0, y: n })];
    g.fillStyle(0x587244, .10); g.fillEllipse(0, n * TH / 2 + 35, n * TW + 90, n * TH + 35);
    const left = diamond[3], bottom = diamond[2], right = diamond[1];
    g.fillStyle(0xa0ac77); g.fillPoints([left, bottom, new Phaser.Math.Vector2(bottom.x, bottom.y + 18), new Phaser.Math.Vector2(left.x, left.y + 18)], true);
    g.fillStyle(0x84965f); g.fillPoints([bottom, right, new Phaser.Math.Vector2(right.x, right.y + 18), new Phaser.Math.Vector2(bottom.x, bottom.y + 18)], true);
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      const corners = [project({ x, y }), project({ x: x + 1, y }), project({ x: x + 1, y: y + 1 }), project({ x, y: y + 1 })];
      if (isWater(this.world, {x,y})) {
        g.fillStyle(0x82bdc1); g.fillPoints(corners,true);
        const centre = project({x:x+.5,y:y+.5});
        g.lineStyle(2, 0xd4f2df, .75);
        g.lineBetween(centre.x-15, centre.y-2, centre.x-1, centre.y-2);
        g.lineBetween(centre.x+2, centre.y+7, centre.x+15, centre.y+7);
        continue;
      }
      const ground = groundAt(x, y);
      const colours = groundPalettes[ground];
      g.fillStyle(colours[(x * 3 + y * 7) % colours.length]); g.fillPoints(corners, true);
      // Ground marks are deterministic and stay inside their tile.
      for (let i = 0; i < 4; i++) {
        const p = project({ x: x + .22 + ((x * 13 + y * 7 + i * 19) % 57) / 100, y: y + .22 + ((x * 3 + y * 17 + i * 11) % 57) / 100 });
        if (ground === 'gravel') {
          g.fillStyle(i % 2 ? 0x8e8d83 : 0xe2ddd0, .8);
          g.fillEllipse(p.x, p.y, 3 + i, 2 + i * .4);
        } else if (ground === 'sand') {
          g.lineStyle(1.3, i % 2 ? 0xf3e3bb : 0xbda270, .65);
          g.lineBetween(p.x - 3, p.y, p.x + 3, p.y + 1);
        } else {
          g.lineStyle(1, ground === 'meadow' ? 0x789755 : 0x8faa69, .5);
          g.lineBetween(p.x - 2, p.y + 2, p.x, p.y - 2);
          g.lineBetween(p.x, p.y + 2, p.x + 3, p.y - 1);
        }
      }
    }
    // Each shared tile edge is drawn just once. Buildings never cover this lattice.
    g.lineStyle(5, 0xe3d7a6, .82);
    for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) {
      for (const [a,b] of [[{x:i,y:j},{x:i,y:j+1}],[{x:j,y:i},{x:j+1,y:i}]]) {
        if (!walkableEdge(this.world,a,b)) continue;
        const start = project(a), end = project(b);
        g.lineBetween(start.x,start.y,end.x,end.y);
      }
    }
    const length = railLength(n);
    const railPoint = (distance:number, offset:number) => {
      const sample = railSample(n,distance);
      const point = project({ x: sample.point.x - sample.direction.y * offset, y: sample.point.y + sample.direction.x * offset });
      point.x = Phaser.Math.Clamp(point.x, -n*TW/2, n*TW/2);
      return point;
    };
    for (let d=.4; d<length-.2; d+=.32) {
      const a=railPoint(d,-.26), b=railPoint(d,.26);
      g.lineStyle(4,0xb79d76); g.lineBetween(a.x,a.y,b.x,b.y);
    }
    for (const offset of [-.15,.15]) {
      g.lineStyle(2,0x788476);
      let previous=railPoint(0,offset);
      for (let d=.1; d<length+.1; d+=.1) {
        const point=railPoint(Math.min(d,length),offset);
        g.lineBetween(previous.x,previous.y,point.x,point.y); previous=point;
      }
    }
    const platform = project({ x: stationTile(this.world).x + .5, y: n + .1 });
    g.fillStyle(0xd5c8a3); g.fillEllipse(platform.x, platform.y, 52, 17);
    for (const tile of [{ x: 0, y: 4 }, { x: 3, y: 1 }, { x: 8, y: 5 }, { x: 5, y: 8 }, { x: 4, y: 6 }]) {
      if (isWater(this.world,tile)) continue;
      const p = project({ x: tile.x + .5, y: tile.y + .5 });
      this.scenery.push(this.add.image(p.x + 7, p.y, 'flower').setScale(.42).setOrigin(.5, .88).setDepth(p.y));
    }
    for (const [x, y, size] of [[-310, -35, 50], [320, 120, 35]]) {
      const cloud = this.add.graphics({ x, y }).setDepth(-1100).setAlpha(.55);
      cloud.fillStyle(0xffffff); cloud.fillEllipse(0, 0, size * 2, size * .65); cloud.fillCircle(-size * .4, -size * .18, size * .37); cloud.fillCircle(size * .1, -size * .3, size * .45);
      this.clouds.push(cloud);
    }
  }

  private fitCamera() {
    const camera = this.cameras.main;
    const { width, height } = this.scale;
    const tray = $('building-menu');
    const leftInset = Math.min(width * .36, tray.offsetLeft + tray.offsetWidth + 8);
    const rightInset = 12;
    const fit = Math.min((width - leftInset - rightInset) / (this.world.size * TW + 40), height / (this.world.size * TH + 112));
    const zoom = fit * this.userZoom;
    camera.setZoom(zoom);
    camera.centerOn(this.pan.x - (leftInset - rightInset) / (2 * zoom), this.world.size * TH / 2 + this.pan.y);
    this.positionRemoveButton();
  }

  private zoom(amount: number) { this.userZoom = Phaser.Math.Clamp(this.userZoom + amount, .7, 4.5); this.fitCamera(); }

  private pointerTile(pointer: Phaser.Input.Pointer): Point | null {
    const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tile = { x: Math.floor(p.y / TH + p.x / TW), y: Math.floor(p.y / TH - p.x / TW) };
    return tile.x >= 0 && tile.y >= 0 && tile.x < this.world.size && tile.y < this.world.size ? tile : null;
  }

  private pointerMove(pointer: Phaser.Input.Pointer) {
    if (this.drag && pointer.isDown) {
      const dx = pointer.x - this.drag.x, dy = pointer.y - this.drag.y;
      if (Math.hypot(dx, dy) > 5) this.drag.moved = true;
      if (this.drag.moved) { this.pan = { x: this.drag.panX - dx / this.cameras.main.zoom, y: this.drag.panY - dy / this.cameras.main.zoom }; this.fitCamera(); }
    }
    this.hover = this.pointerTile(pointer);
    this.drawHighlight();
  }

  private setBuildMode(kind: BuildingKind | null) {
    this.buildMode = kind;
    for (const building of Object.keys(BUILDINGS) as BuildingKind[]) $(building === 'woodcutter' ? 'build-hut' : `build-${building}`).setAttribute('aria-pressed', String(kind === building));
    $('game').style.cursor = kind ? 'crosshair' : 'grab';
    this.positionRemoveButton();
    this.drawHighlight();
  }

  private positionRemoveButton() {
    const button = $('remove-building');
    const selected = this.buildMode ? undefined : this.world.buildings.find(b => b.id === this.selected);
    if (!selected) { button.hidden = true; return; }
    const camera = this.cameras.main;
    const point = project({ x: selected.tile.x + .5, y: selected.tile.y + .5 });
    const x = (point.x - camera.scrollX - camera.width / 2) * camera.zoom + camera.width / 2;
    const y = (point.y - camera.scrollY - camera.height / 2) * camera.zoom + camera.height / 2;
    button.hidden = x < 0 || y < 0 || x > camera.width || y > camera.height;
    const gap = 34 * camera.zoom + 5;
    button.style.left = `${Math.max(4, x + gap + 38 <= camera.width ? x + gap : x - gap - 38)}px`;
    button.style.top = `${Phaser.Math.Clamp(y, 20, camera.height - 20)}px`;
  }

  private drawHighlight() {
    const g = this.highlight; g.clear();
    const tile = this.buildMode ? this.hover : this.world.buildings.find(h => h.id === this.selected)?.tile;
    if (!tile) return;
    const valid = isEmpty(this.world, tile);
    const colour = !this.buildMode || valid ? 0x62814a : 0xb56048;
    const corners = [project(tile), project({ x: tile.x + 1, y: tile.y }), project({ x: tile.x + 1, y: tile.y + 1 }), project({ x: tile.x, y: tile.y + 1 })];
    g.fillStyle(colour, .13); g.fillPoints(corners, true); g.lineStyle(2.5, colour, .85); g.strokePoints(corners, true);
    if (this.buildMode) {
      const p = project({ x: tile.x + .5, y: tile.y + .5 });
      g.lineStyle(3, colour);
      if (valid) { g.lineBetween(p.x - 6, p.y, p.x + 6, p.y); g.lineBetween(p.x, p.y - 5, p.x, p.y + 5); }
      else { g.lineBetween(p.x - 6, p.y - 5, p.x + 6, p.y + 5); g.lineBetween(p.x - 6, p.y + 5, p.x + 6, p.y - 5); }
    }
  }

  private syncBuildings() {
    const occupiedHomes = new Set(activeWorkers(this.world).filter(worker => worker.phase === 'resting').map(worker => worker.homeId));
    for (const hut of this.world.buildings) {
      const p = project({ x: hut.tile.x + .5, y: hut.tile.y + .5 });
      if (!this.buildings.has(hut.id)) {
        this.buildings.set(hut.id, this.add.image(p.x, p.y, 'site').setOrigin(.5, HUT_ORIGIN_Y).setScale(.5).setDepth(p.y));
        this.badges.set(hut.id, this.add.text(p.x, p.y + 14, '', { fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#51613d', backgroundColor: '#fff9e8', padding: { x: 4, y: 2 } }).setOrigin(.5, 0).setDepth(1100));
        this.progress.set(hut.id, this.add.graphics().setDepth(1101));
      }
      const farmTexture = hut.crop === 'ripe' ? 'farm-ripe' : hut.crop === 'growing' ? hut.growth < RULES.growSeconds / 2 ? 'farm-sprouts' : 'farm-growing' : 'farm-empty';
      const baking = activeWorkers(this.world).some(w => w.job?.buildingId === hut.id && w.phase === 'baking');
      const homes = housingCapacity(hut.kind);
      const texture = homes && occupiedHomes.has(hut.id) ? `${hut.kind}-lit` : hut.kind === 'sheep-pasture' && hut.crop === 'ripe' ? 'pasture-ripe' : hut.kind === 'orchard' ? (hut.crop === 'ripe' ? 'orchard-ripe' : 'orchard-growing') : hut.kind === 'press' && activeWorkers(this.world).some(w => w.job?.buildingId === hut.id && w.phase === 'pressing') ? 'press-working' : hut.kind === 'woodcutter' ? 'hut' : hut.kind === 'farm' ? farmTexture : hut.kind === 'bakery' && baking ? 'bakery-baking' : hut.kind;
      this.buildings.get(hut.id)!.setTexture(hut.built ? texture : ['farm', 'orchard', 'garden'].includes(hut.kind) ? `site-${hut.kind}` : 'site');
      this.badges.get(hut.id)!.setText(hut.built ? homes ? `☻ ${allWorkers(this.world).filter(w => w.homeId === hut.id && w.settled).length}/${homes}`
        : ['playground', 'garden'].includes(hut.kind) ? '' : hut.kind === 'quarry' ? `🪨 ${hut.stone}/${RULES.stoneCapacity}` : hut.kind === 'orchard' ? `🍎 ${hut.apples}/${RULES.appleCapacity}` : hut.kind === 'press' ? `🍎 ${hut.apples} · 🧃 ${hut.juice}/${RULES.juiceCapacity}`
        : hut.kind === 'sheep-pasture' ? '🐑'
        : hut.kind === 'shepherd-house' ? `🧶 ${hut.wool}/${RULES.woolCapacity}`
        : hut.kind === 'clothier' ? `🧶 ${hut.wool} · 👕 ${hut.clothes}/${RULES.clothesCapacity}`
        : hut.kind === 'fishing-hut' ? `🐟 ${hut.fish}/${RULES.fishCapacity}`
        : hut.kind === 'fish-kitchen' ? `🐟 ${hut.fish} · 🌾 ${hut.wheat} · 🥢 ${hut.fingers}/${RULES.fingersCapacity}`
        : hut.kind === 'farm' ? `🌾 ${hut.wheat} / ${RULES.wheatCapacity}` : hut.kind === 'bakery' ? `🌾 ${hut.wheat} · 🍞 ${hut.bread}/${RULES.breadCapacity}` : `🪵 ${hut.wood} / ${hut.capacity}`
        : hut.progress ? '🔨' : hut.cost ? `🪵 ${hut.materials}/${hut.cost}${hut.stoneCost ? ` · 🪨 ${hut.stoneMaterials}/${hut.stoneCost}` : ''}` : '⌛');
      this.badges.get(hut.id)!.setVisible(!['playground', 'garden'].includes(hut.kind) || !hut.built);
      const bar = this.progress.get(hut.id)!; bar.clear();
      const growing = hut.built && (['farm', 'orchard', 'sheep-pasture'].includes(hut.kind)) && hut.crop === 'growing';
      if (!hut.built || growing) {
        const fraction = growing ? hut.growth / (hut.kind === 'orchard' ? RULES.fruitSeconds : hut.kind === 'sheep-pasture' ? RULES.fleeceSeconds : RULES.growSeconds) : hut.progress;
        bar.fillStyle(0xfff8e5); bar.fillRoundedRect(p.x - 22, p.y + 33, 44, 6, 3);
        if (fraction > 0) {
          bar.fillStyle(growing ? 0xb29a4c : 0x78945b);
          bar.fillRoundedRect(p.x - 21, p.y + 34, 42 * fraction, 4, 2);
        }
      }
    }
  }

  private togglePause() {
    this.paused = !this.paused;
    this.syncPauseButton();
    this.updateUI();
    this.saveGame();
  }

  private syncPauseButton() {
    $('pause').textContent = this.paused ? '▷' : 'Ⅱ';
    $('pause').setAttribute('aria-label', this.paused ? 'Resume game' : 'Pause game');
    $('pause').title = this.paused ? 'Resume (Space)' : 'Pause (Space)';
    $('pause').setAttribute('aria-pressed', String(this.paused));
  }

  private reset() {
    this.restoreVillage({ world: createWorld({ villageLife: true }), paused: false, view: { zoom: 1, pan: { x: 0, y: 0 } } });
    this.saveGame(true);
  }

  private restoreVillage(saved: SavedGame) {
    this.world = saved.world;
    this.selected = null;
    this.drag = null;
    this.hover = null;
    this.drawTerrain();
    for (const images of this.people) for (const object of Object.values(images)) object.destroy();
    this.people = [];
    for (const map of [this.buildings, this.badges, this.progress]) { for (const object of map.values()) object.destroy(); map.clear(); }
    this.setBuildMode(null);
    this.userZoom = saved.view.zoom;
    this.pan = saved.view.pan;
    this.paused = saved.paused;
    this.fitCamera();
    this.syncBuildings();
    this.syncPauseButton();
    this.updateUI();
  }

  private updateUI() {
    this.positionRemoveButton();
    const n = needs(this.world);
    const workersWithClothes = activeWorkers(this.world).filter(worker => worker.clothed).length;
    const indicators = [
      ['need-homes', n.homes, 'have a home'],
      ['need-bread', n.bread, 'have eaten bread'],
      ['need-play', n.play, 'have visited the playground'],
      ['need-juice', n.juice, 'have drunk juice'],
      ['need-clothes', workersWithClothes, 'have picked up clothes'],
      ['need-fingers', fishMeals(this.world), 'have eaten fish fingers'],
      ['need-flowers', flowerVisits(this.world), 'have visited the flower garden'],
    ] as const;
    for (const [id, count, description] of indicators) {
      const badge = $(id);
      const missing = n.total - count;
      const fulfilled = n.total > 0 && missing === 0;
      const value = badge.querySelector<HTMLElement>('.need-value')!;
      value.hidden = n.total === 0;
      value.textContent = fulfilled ? '✓' : String(missing);
      badge.classList.toggle('fulfilled', fulfilled);
      badge.classList.toggle('unmet', missing > 0);
      badge.title = n.total ? `${count} of ${n.total} villagers ${description}` : `No villagers yet. Tracks villagers who ${description}.`;
      badge.setAttribute('aria-label', badge.title);
    }
    $('need-bread').hidden = !n.breadRequired;
    $('need-clothes').hidden = this.world.train.trips < 6;
    $('need-fingers').hidden = this.world.train.trips < 5;
    $('need-flowers').hidden = this.world.train.trips < 4;
    $('need-juice').hidden = !n.juiceRequired;
    const available = availableBuildings(this.world);
    if (this.buildMode && !available.includes(this.buildMode)) this.setBuildMode(null);
    for (const kind of Object.keys(BUILDINGS) as BuildingKind[]) {
      $(kind === 'woodcutter' ? 'build-hut' : `build-${kind}`).hidden = !available.includes(kind);
    }
    const tray = $('building-menu');
    const size = String(available.length);
    if (tray.dataset.size !== size) {
      tray.dataset.size = size;
      this.fitCamera();
    }
  }

  update(_time: number, delta: number) {
    if (!this.paused && !document.querySelector('dialog[open]')) advance(this.world, Math.min(delta / 1000, .1));
    this.syncBuildings();
    for (const tree of this.world.trees) {
      this.trunks.get(tree.id)!.setTexture(tree.regrow > 0 ? 'stump' : 'tree-trunk');
      this.trees.get(tree.id)!.setVisible(tree.regrow === 0);
    }
    const workers = activeWorkers(this.world);
    const positions = workers.map(w => project(w.position));
    const visiblePositions = positions.filter((_, i) => workers[i].phase !== 'resting');
    for (const tree of this.world.trees) {
      const centre = project({ x: tree.tile.x + .5, y: tree.tile.y + .5 });
      // Compare painted silhouettes, not the much larger transparent texture bounds.
      // Only a foreground canopy can obscure a building; trunks stay solid.
      const hidesBuilding = this.world.buildings.some(building => {
        const p = project({ x: building.tile.x + .5, y: building.tile.y + .5 });
        const height = !building.built ? 62 : building.kind === 'farm' ? 27 : 70;
        return centre.y > p.y && Math.abs(centre.x - p.x) < 64
          && centre.y - 92 < p.y + 12 && centre.y - 22 > p.y - height;
      });
      const hidesWorker = visiblePositions.some(p => Math.abs(p.x - centre.x) < 38 && p.y > centre.y - 92 && p.y < centre.y + 4);
      this.trees.get(tree.id)!.setAlpha(hidesBuilding || hidesWorker ? .45 : 1);
    }
    for (const hut of this.world.buildings) {
      const centre = project({ x: hut.tile.x + .5, y: hut.tile.y + .5 });
      this.buildings.get(hut.id)!.setAlpha(!['farm','orchard','quarry','garden'].includes(hut.kind) && visiblePositions.some(p => Math.abs(p.x - centre.x) < 34 && p.y > centre.y - 65 && p.y < centre.y + 4) ? .45 : 1);
    }
    workers.forEach((worker, i) => {
      if (!this.people[i]) this.people.push({
        person: this.add.image(0, 0, `worker-${i % 3}`).setOrigin(.5, .88).setScale(.48),
        fishMeal: this.add.image(0, 0, 'fish-fingers').setScale(.36).setDepth(1200),
        cargo: this.add.image(0, 0, 'logs').setScale(.43),
        tool: this.add.image(0, 0, 'tool').setOrigin(.28, .8).setScale(.4),
        activity: this.add.text(0, 0, '', { fontSize: '14px', color: '#c45e53' }).setOrigin(.5, 1),
        heart: this.add.image(0, 0, 'heart').setOrigin(.5, 1).setScale(.5).setVisible(false).setDepth(1200),
      });
      const images = this.people[i], p = positions[i];
      const resting = worker.phase === 'resting';
      const entering = worker.phase === 'walking-home' && worker.route.length === 0;
      const leaving = worker.phase === 'leaving-home';
      if (entering || leaving) {
        const progress = Phaser.Math.Clamp(worker.elapsed / homeDoorSeconds, 0, 1);
        const towardDoor = entering ? progress : 1 - progress;
        p.x -= 12 * towardDoor;
        p.y -= 13 * towardDoor;
        images.person.setAlpha(1 - towardDoor);
      } else images.person.setAlpha(1);
      images.person.setVisible(!resting);
      // Small offsets keep neighbours sharing a corner distinguishable.
      p.x += (i % 3 - 1) * 5; p.y += Math.floor(i / 3) * 3;
      const bounce = worker.route.length || worker.phase === 'playing' ? Math.sin(this.world.time * 15 + i) * 1.5 : 0;
      images.person.setPosition(p.x, p.y + bounce).setDepth(p.y + 3);
      const next = worker.route[0]; if (next) images.person.setFlipX(project(next).x < p.x);
      const resource = carriedResource(this.world, worker);
      images.cargo.setTexture(resource === 'wood' ? 'logs' : resource === 'wheat' ? 'wheat-sack' : resource === 'stone' ? 'stones' : resource === 'apples' ? 'apple-basket' : resource === 'juice' ? 'juice-crate' : resource === 'wool' ? 'wool-cargo' : resource === 'fish' ? 'fish-cargo' : 'bread-basket');
      images.cargo.setVisible(worker.carried > 0).setPosition(p.x + 9, p.y - 13 + bounce).setDepth(p.y + 4);
      const working = ['building', 'chopping', 'sowing', 'harvesting', 'baking', 'mining', 'picking', 'pressing', 'fishing', 'cooking-fish', 'shearing', 'sewing'].includes(worker.phase);
      images.tool.setTexture(worker.phase === 'fishing' ? 'fishing-rod' : worker.phase === 'cooking-fish' ? 'baking-paddle' : worker.phase === 'mining' ? 'pickaxe' : worker.phase === 'picking' ? 'apple-basket' : worker.phase === 'pressing' ? 'tool' : worker.phase === 'sowing' ? 'seed-bag' : worker.phase === 'harvesting' ? 'sickle' : worker.phase === 'baking' ? 'baking-paddle' : 'tool');
      images.tool.setVisible(working).setPosition(p.x + 10, p.y - 16).setDepth(p.y + 4).setRotation(Math.sin(this.world.time * 10 + i) * .55);
      images.fishMeal.setVisible(worker.phase === 'eating-fingers').setPosition(p.x,p.y-65);
      const activity = worker.phase === 'eating' ? '🍞' : worker.phase === 'moving-in' ? '🏠' : worker.phase === 'drinking' ? '🧃' : worker.phase === 'admiring-flowers' ? '🌷' : worker.phase === 'getting-clothes' ? '👕' : '';
      images.activity.setText(activity).setVisible(Boolean(activity)).setPosition(p.x, p.y - 65).setDepth(1200);
      const enjoyingPlay = worker.phase === 'playing' || (worker.lastPlay !== null && this.world.time - worker.lastPlay < 3);
      images.heart.setVisible(enjoyingPlay && !resting).setPosition(p.x, p.y - 65)
        .setScale(.5 + Math.sin(this.world.time * 5 + i) * .025);
    });
    for (const mountain of this.world.mountains) {
      const centre = project({x:mountain.tile.x+.5,y:mountain.tile.y+.5});
      const hidesWorker = activeWorkers(this.world).some(w => {
        if (w.phase === 'resting') return false;
        const p=project(w.position);
        return p.y < centre.y && p.y > centre.y-65 && Math.abs(p.x-centre.x)<34;
      });
      this.mountains.get(mountain.id)!.setAlpha(hidesWorker ? .45 : 1);
    }
    const train = this.world.train;
    const stop = trainStop(this.world), length = railLength(this.world.size);
    const t = Math.min(1, train.elapsed / trainArrivalSeconds(this.world));
    const distance = train.phase === 'arriving' ? length + 3 - (length + 3 - stop) * t
      : train.phase === 'departing' ? stop - (stop+3) * Math.min(1, train.elapsed/trainDepartureSeconds(this.world)) : stop;
    this.train.forEach((image,i) => {
      const sample=railSample(this.world.size,distance+i*1.5), p=project(sample.point);
      const dx=-(sample.direction.x-sample.direction.y)*TW/2, dy=-(sample.direction.x+sample.direction.y)*TH/2;
      const angle=Math.atan2(dy,dx), up=dy<0, facingLeft=dx<0;
      image.setTexture(`${i===0 ? 'engine' : 'carriage'}-${up ? 'up' : 'down'}`).setFlipX(facingLeft);
      const base=facingLeft ? (up ? -Math.PI+Math.atan2(TH,TW) : Math.PI-Math.atan2(TH,TW)) : (up ? -1 : 1)*Math.atan2(TH,TW);
      image.setRotation(Phaser.Math.Angle.Wrap(angle-base));
      const halfWidth=image.displayWidth/2, left=-this.world.size*TW/2, right=-left;
      const cropStart=Math.min(image.width,Math.max(0,(left-(p.x-halfWidth))/image.scaleX));
      const cropEnd=Math.max(cropStart,Math.min(image.width,(right-(p.x-halfWidth))/image.scaleX));
      image.setCrop(cropStart,0,cropEnd-cropStart,image.height);
      image.setVisible(cropEnd>cropStart && ['arriving','stopped','departing'].includes(train.phase)).setPosition(p.x,p.y).setDepth(p.y+2);
    });
    this.saveElapsed += delta;
    if (this.saveElapsed >= 5000 && !document.querySelector('dialog[open]')) this.saveGame();
    this.uiElapsed += delta;
    if (this.uiElapsed > 100) { this.updateUI(); this.uiElapsed = 0; }
  }
}
