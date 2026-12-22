import Phaser from 'phaser';

type Brush = CanvasRenderingContext2D;
// All building textures use (90, 150) as the centre of their ground footprint.
export const HUT_ORIGIN_Y = 150 / 200;
function shape(c: Brush, points: number[][], fill: string, stroke = '#5a6244', width = 1.7) {
  c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = stroke; c.lineWidth = width; c.lineJoin = 'round'; c.stroke();
}
function oval(c: Brush, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
}
function line(c: Brush, points: number[][], colour: string, width = 2) {
  c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = colour; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}

type RoofPoint = [number, number];
type RoofMaterial = 'tiles' | 'shingles' | 'boards';
type RoofPalette = { light: string; dark: string; outline: string };
type RoofOptions = {
  // Three corners of the wall top, from left to front to right.
  walls: [RoofPoint, RoofPoint, RoofPoint];
  rise: number;
  palette: RoofPalette;
  material: RoofMaterial;
  gableFill?: string;
  wallOutline?: string;
};

const ROOFS = {
  blue: { light: '#83a5ae', dark: '#64848f', outline: '#506b76' },
  terracotta: { light: '#c38359', dark: '#a66346', outline: '#85553b' },
  brown: { light: '#a88269', dark: '#8b6557', outline: '#755345' },
  green: { light: '#8ca26c', dark: '#687f53', outline: '#60724d' },
  mauve: { light: '#aa7b94', dark: '#835b73', outline: '#75546a' },
  olive: { light: '#87916c', dark: '#737d59', outline: '#687351' },
  press: { light: '#bb7156', dark: '#9e5945', outline: '#8c5b43' },
  fishing: { light: '#568b87', dark: '#477975', outline: '#416e69' },
  station: { light: '#6e9994', dark: '#5d837e', outline: '#506f69' },
} satisfies Record<string, RoofPalette>;

const ROOF_OVERHANG = 2;
const ROOF_THICKNESS = 2.2;
const ROOF_STROKE = 1.4;

function roofSurface(c: Brush, points: [RoofPoint, RoofPoint, RoofPoint, RoofPoint],
  fill: string, palette: RoofPalette, material: RoofMaterial) {
  shape(c, points, fill, palette.outline, ROOF_STROKE);
  // u follows the ridge, v runs down the slope. All seams stay on the face.
  const at = (u: number, v: number): RoofPoint => [
    (1-v)*(points[0][0]+u*(points[1][0]-points[0][0])) + v*(points[3][0]+u*(points[2][0]-points[3][0])),
    (1-v)*(points[0][1]+u*(points[1][1]-points[0][1])) + v*(points[3][1]+u*(points[2][1]-points[3][1])),
  ];
  c.save();
  c.globalAlpha *= .48;
  if (material === 'boards') {
    for (const u of [.2,.4,.6,.8]) line(c, [at(u,0),at(u,1)], palette.outline, .9);
  } else {
    for (const v of [.25,.5,.75]) line(c, [at(0,v),at(1,v)], palette.outline, .9);
    if (material === 'shingles') {
      for (let row=0; row<4; row++) {
        for (const u of row%2 ? [.125,.375,.625,.875] : [.25,.5,.75]) {
          line(c, [at(u,row/4),at(u,(row+1)/4)], palette.outline, .75);
        }
      }
    }
  }
  c.restore();
}

function roofFascia(c: Brush, a: RoofPoint, b: RoofPoint, palette: RoofPalette) {
  const lower = ([x,y]: RoofPoint): RoofPoint => [x,y+ROOF_THICKNESS];
  shape(c, [a,b,lower(b),lower(a)], palette.dark, palette.outline, .9);
}

function roofFrame(options: RoofOptions) {
  const [left, front, right] = options.walls;
  const u: RoofPoint = [front[0]-left[0],front[1]-left[1]];
  const v: RoofPoint = [right[0]-front[0],right[1]-front[1]];
  const point = (a: number,b: number,z=0): RoofPoint => [
    left[0]+a*u[0]+b*v[0], left[1]+a*u[1]+b*v[1]-z,
  ];
  return { point, du: ROOF_OVERHANG/Math.abs(u[0]), dv: ROOF_OVERHANG/Math.abs(v[0]) };
}

function drawGableRoof(c: Brush, options: RoofOptions) {
  const {point,du,dv} = roofFrame(options);
  const {rise,palette,material,gableFill,wallOutline} = options;
  // Close the visible gable with the actual wall plane, not the overhanging ridge.
  if (gableFill) shape(c,[point(1,0),point(1,1),point(1,.5,rise)],gableFill,wallOutline);
  const a = -du, b = 1+du;
  const eaveZ = -2*rise*dv;
  const ridgeBack = point(a,.5,rise), ridgeFront = point(b,.5,rise);
  const nearBack = point(a,-dv,eaveZ), nearFront = point(b,-dv,eaveZ);
  const farBack = point(a,1+dv,eaveZ), farFront = point(b,1+dv,eaveZ);
  // The far slope faces the camera only on a shallow roof. For steeper roofs
  // its projected winding flips, so only its front fascia should be visible.
  const ridgeX = ridgeFront[0] - ridgeBack[0], ridgeY = ridgeFront[1] - ridgeBack[1];
  const farX = farFront[0] - ridgeFront[0], farY = farFront[1] - ridgeFront[1];
  if (ridgeX * farY - ridgeY * farX < 0) {
    roofSurface(c,[ridgeBack,ridgeFront,farFront,farBack],palette.dark,palette,material);
  }
  roofSurface(c,[ridgeBack,ridgeFront,nearFront,nearBack],palette.light,palette,material);
  // Both planes share an extended ridge and end in solid, closed fascia boards.
  roofFascia(c,nearBack,nearFront,palette);
  roofFascia(c,nearFront,ridgeFront,palette);
  roofFascia(c,ridgeFront,farFront,palette);
}

function drawShedRoof(c: Brush, options: RoofOptions) {
  const {point,du,dv} = roofFrame(options);
  const {rise,palette,material,gableFill,wallOutline} = options;
  // Enclosed buildings need a wedge wall beneath the raised side of the roof.
  // Leave this out for open shelters such as the woodcutter.
  if (gableFill) shape(c,[point(1,0),point(1,1),point(1,1,rise)],gableFill,wallOutline);
  const a = -du, b = 1+du;
  const nearBack = point(a,-dv,-rise*dv), nearFront = point(b,-dv,-rise*dv);
  const farBack = point(a,1+dv,rise*(1+dv)), farFront = point(b,1+dv,rise*(1+dv));
  roofSurface(c,[farBack,farFront,nearFront,nearBack],palette.light,palette,material);
  roofFascia(c,nearBack,nearFront,palette);
  roofFascia(c,nearFront,farFront,palette);
}

function chimney(c: Brush, x: number, y: number, height: number) {
  const top = y - height;
  const outline = '#88644d';
  shape(c, [[x, y], [x + 7, y + 3.5], [x + 7, top + 3.5], [x, top]], '#bd9071', outline, 1);
  shape(c, [[x + 7, y + 3.5], [x + 13, y - 2], [x + 13, top + .5], [x + 7, top + 3.5]], '#9f735b', outline, 1);
  shape(c, [[x, top], [x + 7, top + 3.5], [x + 13, top + .5], [x + 6, top - 3]], '#e2b79a', outline, 1);
  shape(c, [[x + 3, top], [x + 7, top + 2], [x + 10, top + .5], [x + 6, top - 1.5]], '#705043', outline, .6);
  line(c, [[x + 1, top + 7], [x + 7, top + 10], [x + 12, top + 7.5]], '#a27860', .9);
}

export function makeArt(scene: Phaser.Scene) {
  function texture(key: string, paint: (c: Brush) => void, w = 180, h = 200) {
    const canvas = document.createElement('canvas'); canvas.width = w * 2; canvas.height = h * 2;
    const c = canvas.getContext('2d')!; c.scale(2, 2); paint(c); scene.textures.addCanvas(key, canvas);
  }
  for (let variant=0;variant<3;variant++) texture(`mountain-${variant}`, c => {
    const peak=76-variant*9;
    shape(c,[[55,150],[67,113],[86,peak],[103,111],[125,150],[91,167]],'#9baba1','#788c80');
    shape(c,[[86,peak],[103,111],[125,150],[91,167],[94,124]],'#7d938b','#788c80');
    shape(c,[[76,99-variant*6],[86,peak],[95,99-variant*5],[86,95-variant*4]],'#dce2d1','#a9b6a7',1);
    line(c,[[66,141],[78,133],[83,115]],'#c4cdb7',2);
    oval(c,70,154,8,4,'#b6bd9b'); oval(c,111,153,6,3,'#9eaf88');
  });
  texture('hut', c => {
    // An open timber shelter, stacked logs and an axe distinguish this workplace.
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#b5a677', '#a19668', 1);
    shape(c, [[84, 124], [111, 112], [111, 143], [84, 157]], '#b49465', '#806444');
    for (let i = 0; i < 4; i++) line(c, [[85, 131 + i * 7], [110, 119 + i * 7]], '#8b704c', 1.4);
    // The low, mossy roof leaves an open front instead of a house door/window.
    line(c, [[61, 119], [61, 146]], '#967347', 4);
    line(c, [[85, 131], [85, 159]], '#967347', 4);
    line(c, [[111, 111], [111, 145]], '#967347', 4);
    drawShedRoof(c, { walls: [[61,119],[85,131],[111,118]], rise: 7,
      palette: ROOFS.olive, material: 'boards' });
    // Oversized log ends read clearly at the default camera zoom.
    for (const [x, y] of [[95, 145], [105, 140], [99, 136]]) {
      line(c, [[x, y], [x + 13, y - 6.5]], '#8b643e', 7);
      oval(c, x, y, 4, 3.5, '#e2bf84'); oval(c, x, y, 1.5, 1.3, '#bd955e');
    }
    shape(c, [[65, 149], [79, 149], [80, 157], [64, 157]], '#a37b4c', '#806444', 1);
    oval(c, 72, 149, 8, 4, '#e8cb95');
    line(c, [[71, 148], [78, 132]], '#91653d', 3);
    shape(c, [[76, 132], [83, 128], [88, 135], [79, 137]], '#a8bcb2', '#60786e', 1.2);
    line(c, [[88, 159], [91, 161]], '#c6ac75', 2);
  });
  for (const lit of [false, true]) texture(lit ? 'house-lit' : 'house', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#c7b888', '#a19668', 1);
    shape(c, [[62, 116], [90, 130], [90, 164], [62, 150]], '#f5e4be', '#957951');
    shape(c, [[90, 130], [118, 116], [118, 150], [90, 164]], '#e7d2a5', '#957951');
    drawGableRoof(c, { walls: [[62,116],[90,130],[118,116]], rise: 25,
      palette: ROOFS.blue, material: 'tiles', gableFill: '#f5e4be', wallOutline: '#957951' });
    chimney(c, 86, 102, 14);
    shape(c, [[72, 133], [83, 138.5], [83, 160.5], [72, 155]], '#ab7652', '#846346', 1.2);
    oval(c, 80, 150, 1, 1, '#e7c780');
    shape(c, [[100, 132], [112, 126], [112, 140], [100, 146]], lit ? '#ffd777' : '#b7d5c7', '#846346', 1.2);
    line(c, [[106, 129], [106, 143]], '#fff2d7', 1.5);
    line(c, [[100, 139], [112, 133]], '#fff2d7', 1.5);
    line(c, [[99, 147], [113, 140]], '#ab7652', 3);
    oval(c, 66, 149, 6, 3, '#91a965');
    for (const [x, y] of [[64, 147], [68, 149], [109, 143]]) oval(c, x, y, 1.5, 1.5, '#d28a79');
    line(c, [[75, 158], [84, 162.5]], '#d6c596', 2);
  });
  for (const lit of [false, true]) texture(lit ? 'large-house-lit' : 'large-house', c => {
    shape(c, [[90,131],[128,150],[90,169],[52,150]], '#c7b888', '#a19668', 1);
    shape(c, [[56,118],[90,135],[90,167],[56,150]], '#f5e4be', '#957951');
    shape(c, [[90,135],[124,118],[124,150],[90,167]], '#e7d2a5', '#957951');
    drawGableRoof(c, { walls: [[56,118],[90,135],[124,118]], rise: 25.5,
      palette: ROOFS.blue, material: 'tiles', gableFill: '#f5e4be', wallOutline: '#957951' });
    chimney(c, 84, 105, 13);
    shape(c, [[70,134],[80,139],[80,162],[70,157]], '#ab7652', '#846346', 1.2);
    for (const [x,y,skew] of [[59,132,4],[97,139,-4],[110,132,-4]]) {
      shape(c, [[x,y],[x+8,y+skew],[x+8,y+skew+10],[x,y+10]], lit ? '#ffd777' : '#b7d5c7', '#846346', 1.2);
    }
  });
  for (const full of [false,true]) texture(full ? 'pasture-ripe' : 'sheep-pasture', c => {
    shape(c, [[90,130],[126,150],[90,168],[54,150]], '#a7bc80', '#81935e');
    line(c, [[54,143],[90,162],[126,143]], '#a28156', 2);
    for (const [x,y] of [[55,150],[72,159],[90,168],[108,159],[125,150]]) line(c, [[x,y],[x,y-11]], '#93744f', 2);
    for (const [x,y] of [[77,144],[100,143],[91,155]]) {
      line(c, [[x-4,y],[x-4,y+4]], '#655d4d', 1.8);
      line(c, [[x+3,y],[x+3,y+4]], '#655d4d', 1.8);
      oval(c,x,y-2,full ? 8 : 6,full ? 5.5 : 4,'#f8f2de');
      oval(c,x+6,y-2,3,3,'#696151');
      oval(c,x+7,y-3,1,1,'#433c35');
    }
  });
  texture('shepherd-house', c => {
    shape(c, [[90,134],[122,150],[90,166],[58,150]], '#c7ae7d', '#a08861');
    const walls: RoofOptions['walls'] = [[64,124],[86,135],[109,123]];
    shape(c, [[64,124],[86,135],[86,155],[64,144]], '#c7a87a', '#8a694b');
    shape(c, [[86,135],[109,123],[109,143],[86,155]], '#ad8d61', '#8a694b');
    shape(c, [[69,130],[82,136.5],[82,153],[69,146.5]], '#695744', '#80654f', 1);
    line(c, [[88,145],[108,135]], '#90734f', 1.3);
    drawShedRoof(c, { walls, rise: 6, palette: ROOFS.green, material: 'boards',
      gableFill: '#ad8d61', wallOutline: '#8a694b' });
    shape(c, [[89,151],[103,144],[116,151],[103,159]], '#b78c5c', '#80654f', 1);
    for (const [x,y] of [[95,151],[102,153],[109,150]]) {
      oval(c,x,y,5,4,'#e1ceb0');
      oval(c,x-1,y-1.6,4,3.2,'#fff4dd');
    }
  });
  texture('clothier', c => {
    shape(c, [[90,134],[122,150],[90,166],[58,150]], '#c7ae7d', '#a08861');
    shape(c, [[62,117],[90,131],[90,164],[62,150]], '#efdbb4', '#957951');
    shape(c, [[90,131],[118,117],[118,150],[90,164]], '#d7bd92', '#957951');
    drawGableRoof(c, { walls: [[62,117],[90,131],[118,117]], rise: 25,
      palette: ROOFS.mauve, material: 'shingles', gableFill: '#efdbb4', wallOutline: '#957951' });
    shape(c, [[70,134],[83,140],[83,159],[70,153]], '#9b745c', '#80654f');
    line(c, [[96,130],[115,121]], '#80654f', 2);
    shape(c, [[100,128],[112,122],[112,142],[100,148]], '#6d99aa', '#577a86', 1);
    line(c, [[102,137],[110,133]], '#a6c6d0', 2);
  });
  texture('wool-cargo', c => {
    oval(c,15,17,11,8,'#d7c8aa');
    for (const [x,y] of [[8,15],[15,11],[21,15],[15,18]]) oval(c,x,y,5,4,'#fff4dd');
  }, 30, 30);
  texture('fish-fingers', c => {
    oval(c,20,20,18,12,'#8baaaa');
    oval(c,20,18,17,10,'#f6f1dc');
    for (let i=0;i<3;i++) {
      line(c, [[12+i*4,22-i*3],[25+i*4,20-i*3]], '#ab6d33', 5);
      line(c, [[12+i*4,21-i*3],[25+i*4,19-i*3]], '#e8ab57', 3);
    }
  }, 40, 35);
  for (const [stage, height, colour] of [
    ['empty', 0, '#739854'], ['sprouts', 4, '#7ba45c'], ['growing', 8, '#a6b267'], ['ripe', 12, '#dfba53'],
  ] as const) texture(`farm-${stage}`, c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#c1a76c', '#9c8152', 1);
    shape(c, [[90, 137], [116, 150], [90, 163], [64, 150]], '#a38557', '#9c8152', 1);
    for (const u of [-.6, -.2, .2, .6]) {
      line(c, [[90 + (u + .75) * 21, 150 + (u - .75) * 10.5], [90 + (u - .75) * 21, 150 + (u + .75) * 10.5]], '#826a46', 1);
      for (const v of [-.6, -.2, .2, .6]) {
        const x = 90 + (u - v) * 21, y = 150 + (u + v) * 10.5;
        if (!height) continue;
        line(c, [[x, y], [x, y - height]], colour, 1.6);
        for (let i = 1; i <= (stage === 'ripe' ? 3 : 1); i++) {
          line(c, [[x, y - height + i * 2], [x - 2.5, y - height + i * 2 - 2], [x, y - height + i * 2], [x + 2.5, y - height + i * 2 - 2]], colour, 1.7);
        }
      }
    }
    // A low fence and a grain sack stay within the one-tile footprint.
    for (const [x, y] of [[60, 150], [76, 158], [90, 165]]) line(c, [[x, y], [x, y - 7]], '#967b52', 2);
    line(c, [[60, 146], [90, 161]], '#c5ad79', 1.5);
    oval(c, 114, 150, 3.5, 3, '#d2bd87'); line(c, [[112, 147], [116, 147]], '#9f8557', 1);
  });
  for (const lit of [false, true]) texture(lit ? 'bakery-baking' : 'bakery', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#c5ac7b', '#9a835b', 1);
    shape(c, [[62, 116], [90, 130], [90, 164], [62, 150]], '#e4bd8b', '#926d4c');
    shape(c, [[90, 130], [118, 116], [118, 150], [90, 164]], '#cca57c', '#926d4c');
    drawGableRoof(c, { walls: [[62,116],[90,130],[118,116]], rise: 25,
      palette: ROOFS.terracotta, material: 'tiles', gableFill: '#e4bd8b', wallOutline: '#926d4c' });
    chimney(c, 87, 102, 21);
    shape(c, [[68, 136], [84, 144], [84, 160], [68, 152]], '#80593d', '#926d4c', 1);
    oval(c, 76, 140, 7.5, 7, '#80593d');
    shape(c, [[71, 140], [81, 145], [81, 156], [71, 151]], lit ? '#efb34e' : '#544637', '#80593d', 1);
    if (lit) { oval(c, 76, 150, 3, 5, '#ffd875'); oval(c, 94, 76, 4, 3, '#fff5da70'); oval(c, 96, 69, 5, 4, '#fff5da50'); }
    shape(c, [[101, 131], [112, 125.5], [112, 139.5], [101, 145]], lit ? '#f3d895' : '#abd0c1', '#926d4c', 1);
    line(c, [[100, 148], [117, 139.5]], '#a77c51', 3);
    for (let i = 0; i < 3; i++) {
      oval(c, 104 + i * 4, 144 - i * 2, 3, 2, '#e3b569');
      line(c, [[103 + i * 4, 142 - i * 2], [104 + i * 4, 144 - i * 2]], '#fff0bc', 1);
    }
    oval(c, 63, 150, 3, 2, '#cfb280');
  });
  texture('playground', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#e4d3a0', '#a19668', 1);
    line(c, [[66, 147], [78, 115], [91, 158]], '#a97e50', 3);
    line(c, [[94, 135], [105, 104], [117, 147]], '#a97e50', 3);
    line(c, [[78, 115], [105, 104]], '#b98856', 4);
    line(c, [[86, 113], [87, 141], [102, 135], [101, 107]], '#776c4b', 1.5);
    shape(c, [[83, 142], [99, 135], [105, 138], [89, 146]], '#ce805f', '#9c664c', 1);
    oval(c, 76, 154, 7, 3, '#b5c47f'); oval(c, 108, 151, 5, 3, '#d7a46c');
  });
  texture('quarry', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#b8b8a2', '#8d9685', 1);
    // A low stone store leaves room in front for the quarry's tools and stock.
    const walls: RoofOptions['walls'] = [[65,123],[85,133],[107,122]];
    shape(c, [[65,123],[85,133],[85,154],[65,144]], '#c5cec0', '#748a7f');
    shape(c, [[85,133],[107,122],[107,143],[85,154]], '#a4b4a7', '#748a7f');
    drawShedRoof(c, { walls, rise: 6, palette: ROOFS.station,
      material: 'boards', gableFill: '#a4b4a7', wallOutline: '#748a7f' });
    shape(c, [[70,130],[79,134.5],[79,151],[70,146.5]], '#716250', '#625a49', 1);
    line(c, [[86,143],[106,133]], '#84998c', 1);
    for (const [x,y] of [[91,157],[100,152],[109,153]]) {
      shape(c, [[x-5,y],[x-3,y-6],[x+3,y-7],[x+6,y-1],[x+1,y+3]], '#d5d9c8', '#899b8b', 1);
    }
    line(c, [[108, 146], [114, 128]], '#a17c4c', 2.5);
    line(c, [[109, 127], [114, 128], [118, 134]], '#657c76', 2.5);
  });
  for (const ripe of [false, true]) texture(ripe ? 'orchard-ripe' : 'orchard-growing', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#b7c68c', '#8c9f6f', 1);
    for (const [x,y] of [[78,144],[103,144],[90,155]]) {
      line(c, [[x,y], [x,y-28]], '#9b7849', 4);
      oval(c, x, y-31, 15, 17, '#7c9f61'); oval(c, x-5, y-38, 12, 11, '#a8bf77');
      for (const [dx,dy] of [[-8,-26],[5,-37],[8,-22]]) {
        oval(c,x+dx,y+dy,ripe ? 3.6 : 2.1,ripe ? 3.8 : 2.1,ripe ? '#d7634d' : '#f1dfbd');
        if (ripe) line(c, [[x+dx,y+dy-3],[x+dx+1,y+dy-5]], '#7a7447', 1);
      }
    }
    line(c, [[62,151],[89,164],[118,150]], '#9ca78e', 4);
    for (const [x,y] of [[67,153],[80,159],[99,159],[112,153]]) line(c, [[x-3,y],[x+3,y-2]], '#d5d6bf', 2);
  });
  for (const working of [false, true]) texture(working ? 'press-working' : 'press', c => {
    shape(c, [[90,134],[122,150],[90,166],[58,150]], '#c6c6ae', '#929e8b', 1);
    shape(c, [[64,124],[87,135],[87,158],[64,147]], '#edcea2', '#94704c');
    shape(c, [[87,135],[108,124],[108,147],[87,158]], '#d5b27f', '#94704c');
    drawShedRoof(c, { walls: [[64,124],[87,135],[108,124]], rise: 7,
      palette: ROOFS.press, material: 'boards', gableFill: '#d5b27f', wallOutline: '#94704c' });
    line(c, [[95,134],[95,115],[115,125],[115,147]], '#8e6945', 3);
    line(c, [[105,121],[105,142]], '#9fa68d', 2);
    line(c, [[97,124],[112,117]], '#96714c', 3);
    oval(c,105,144,9,5,'#9f7248');
    shape(c, [[96,142],[96,151],[105,156],[114,151],[114,142]], '#c7a270', '#8f6d48', 1);
    for (let i=0;i<3;i++) oval(c,101+i*4,143-i%2*3,3,3,'#d9674d');
    for (const x of [75,82]) {
      shape(c, [[x-2,151],[x-2,141],[x,138],[x+2,141],[x+2,151]], '#d5d7ad', '#8b9d7a', 1);
      shape(c, [[x-1,149],[x-1,144],[x+1,144],[x+1,149]], '#e3aa52', '#d5a558', .5);
    }
    if (working) line(c, [[112,150],[117,154]], '#e8b555', 2);
  });
  texture('station', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#d4c298', '#a19668', 1);
    shape(c, [[69, 128], [90, 138], [90, 157], [69, 147]], '#f0dfb5', '#846346');
    shape(c, [[90, 138], [111, 127], [111, 147], [90, 157]], '#d9c696', '#846346');
    drawShedRoof(c, { walls: [[69,128],[90,138],[111,127]], rise: 7,
      palette: ROOFS.station, material: 'boards', gableFill: '#d9c696', wallOutline: '#846346' });
    shape(c, [[96, 136], [105, 131], [105, 150], [96, 155]], '#8c6b4c');
    oval(c, 80, 133, 4, 4, '#fff9e6'); line(c, [[80, 130], [80, 133], [82, 134]], '#715d46', 1);
    line(c, [[63, 151], [63, 130]], '#917852', 2);
    shape(c, [[54, 128], [72, 128], [72, 136], [54, 136]], '#f8eac3', '#917852', 1);
    line(c, [[58, 132], [68, 132]], '#698975', 2);
  });
  for (const up of [false,true]) for (const engine of [true,false]) texture(`${engine ? 'engine' : 'carriage'}-${up ? 'up' : 'down'}`, c => {
    const p = (a:number,b:number,z:number):number[] => [90+a+(up ? b : -b),150+((up ? -a : a)+b)/2-z];
    const box = (a0:number,a1:number,b0:number,b1:number,z0:number,z1:number,colour:string) => {
      const faces = [
        [p(a0,b0,z0),p(a1,b0,z0),p(a1,b0,z1),p(a0,b0,z1)],
        [p(a0,b1,z0),p(a1,b1,z0),p(a1,b1,z1),p(a0,b1,z1)],
        [p(a0,b0,z0),p(a0,b1,z0),p(a0,b1,z1),p(a0,b0,z1)],
        [p(a1,b0,z0),p(a1,b1,z0),p(a1,b1,z1),p(a1,b0,z1)],
      ].sort((a,b)=>a.reduce((s,p)=>s+p[1],0)-b.reduce((s,p)=>s+p[1],0));
      for (const face of faces) shape(c,face,colour,'#637768',1);
      shape(c,[p(a0,b0,z1),p(a1,b0,z1),p(a1,b1,z1),p(a0,b1,z1)],'#b9bea0','#637768',1);
    };
    oval(c,90,154,37,10,'#45563c25');
    for (const a of [-20,19]) for (const b of [-12,12]) { const q=p(a,b,3); oval(c,q[0],q[1],5,7,'#5e6957'); oval(c,q[0],q[1],2,3,'#d6bb7c'); }
    box(-27,27,-11,11,7,17,engine ? '#749b88' : '#cd9d70');
    if (engine) {
      box(-24,-5,-10,10,17,39,'#91b6a3');
      for (const b of [-10,10]) shape(c,[p(-21,b,24),p(-9,b,24),p(-9,b,34),p(-21,b,34)],'#d9e6c2','#637768',1);
      box(-27,-2,-13,13,39,42,'#cbac77');
      box(-1,23,-9,9,17,29,'#a9bba0');
      const chimney=p(15,0,29), top=p(15,0,45);
      line(c,[chimney,top],'#577064',7); oval(c,top[0],top[1],5,3,'#748b76');
      oval(c,top[0]+2,top[1]-12,6,4,'#fffdf1b0'); oval(c,top[0]+5,top[1]-23,9,6,'#fffdf175');
      const lamp=p(27,0,22); oval(c,lamp[0],lamp[1],3,4,'#ffe6a1');
    } else {
      box(-26,26,-10,10,17,36,'#e4c89a');
      for (const b of [-10,10]) for (const a of [-20,-5,10]) shape(c,[p(a,b,23),p(a+10,b,23),p(a+10,b,32),p(a,b,32)],'#add1bc','#8d8060',1);
      box(-29,29,-13,13,36,40,'#7f9a89');
    }
  });
  for (const planted of [false, true]) texture(planted ? 'garden' : 'site-garden', c => {
    shape(c, [[90, 133], [122, 150], [90, 167], [58, 150]], '#b6a273', '#9d8b63', 1);
    shape(c, [[90, 138], [114, 150], [90, 162], [66, 150]], planted ? '#819653' : '#9a7951', '#82734b', 1);
    const flowers = [[75, 148], [87, 144], [99, 145], [83, 155], [96, 155], [106, 151]];
    flowers.forEach(([x, y], i) => {
      if (!planted) { oval(c, x, y, 3, 1.5, '#795b3f'); return; }
      const top = y - 10 - (i % 3) * 2;
      line(c, [[x, y], [x, top], [x + 4, top + 5]], '#586e3d', 1.5);
      const petal = ['#e87983', '#ecd262', '#b69bce'][i % 3];
      for (const [dx, dy] of [[-2,0],[2,0],[0,-2],[0,2]]) oval(c, x + dx, top + dy, 2.6, 2.4, petal);
      oval(c, x, top, 1.5, 1.5, '#f6e5ad');
    });
  });
  for (const kind of ['farm', 'orchard']) texture(`site-${kind}`, c => {
    shape(c, [[90, 135], [120, 150], [90, 165], [60, 150]], '#b49a67', '#988053', 1);
    if (kind === 'farm') {
      for (const [x, y] of [[72, 150], [80, 146], [88, 142], [96, 140]]) {
        line(c, [[x, y], [x + 19, y + 9.5]], '#8b704b', 2);
        line(c, [[x, y + 2], [x + 19, y + 11.5]], '#c9ac75', 1.5);
      }
    } else {
      for (const [x, y] of [[76, 149], [95, 145], [92, 158]]) {
        oval(c, x, y, 7, 3, '#826849');
        line(c, [[x + 2, y], [x + 2, y - 9]], '#a27a4d', 2);
        line(c, [[x + 2, y - 9], [x + 7, y - 7], [x + 2, y - 5]], '#e7cc88', 2);
      }
    }
    line(c, [[105, 154], [112, 142]], '#97714b', 2);
    shape(c, [[102, 153], [108, 155], [106, 159], [102, 158]], '#a9b5a3', '#768979', 1);
  });
  texture('site', c => {
    shape(c, [[90, 134], [122, 150], [90, 166], [58, 150]], '#ccb982', '#9b895a', 1);
    line(c, [[62, 150], [62, 116], [90, 130], [118, 116], [118, 150]], '#a98458', 3);
    line(c, [[90, 130], [90, 164]], '#a98458', 3);
    line(c, [[62, 116], [76, 93], [104, 107], [90, 130]], '#b5976b', 2.5);
    line(c, [[76, 93], [90, 102], [118, 116], [104, 107]], '#b5976b', 2.5);
    line(c, [[75, 153], [87, 159]], '#856744', 3);
    line(c, [[77, 151], [89, 157]], '#c69e66', 3);
    oval(c, 108, 151, 5, 2.5, '#bd9560');
  });
  texture('tree-trunk', c => {
    oval(c, 90, 171, 32, 10, '#50644020');
    shape(c, [[86, 130], [94, 129], [97, 172], [86, 174]], '#a78557', '#806c44');
    line(c, [[91, 151], [111, 127]], '#96774e', 5);
    line(c, [[85, 163], [82, 172]], '#7e9254', 2);
    oval(c, 70, 169, 4, 2, '#839b59');
  });
  for (let variant = 0; variant < 3; variant++) texture(`tree-${variant}`, c => {
    // Compact foliage leaves more of the neighbouring tiles visible.
    c.translate(90, 171); c.scale(.82, .78); c.translate(-90, -171);
    const palettes = [['#719753', '#87aa62', '#a3bb72'], ['#6b9360', '#83a873', '#a4be8a'], ['#73985c', '#91af64', '#b0c777']];
    const p = palettes[variant];
    for (const [x, y, r] of [[70, 115, 25], [109, 113, 29], [89, 88, 31], [73, 86, 23], [111, 90, 25]]) oval(c, x, y, r, r * .88, p[0]);
    oval(c, 73, 105, 25, 24, p[1]); oval(c, 103, 92, 29, 28, p[1]); oval(c, 86, 72, 21, 18, p[2]);
    oval(c, 66, 92, 14, 16, p[2]); oval(c, 116, 86, 11, 15, p[2]);
    oval(c, 108, 118, 14, 10, p[0]);
  });
  texture('stump', c => {
    oval(c, 90, 173, 22, 6, '#50644019');
    shape(c, [[80, 163], [101, 164], [104, 175], [78, 175]], '#94774e', '#846b46');
    oval(c, 91, 163, 12, 5, '#d9bd81');
    c.strokeStyle = '#a68c5d'; c.lineWidth = 1; c.beginPath(); c.ellipse(91, 163, 7, 2.5, 0, 0, Math.PI * 2); c.stroke();
    line(c, [[107, 173], [110, 166]], '#819557', 2); oval(c, 114, 167, 5, 2, '#91aa63');
  });
  for (let variant = 0; variant < 3; variant++) texture(`worker-${variant}`, c => {
    oval(c, 32, 62, 12, 4, '#45563c30');
    line(c, [[28, 48], [27, 60]], '#625641', 5); line(c, [[36, 48], [38, 60]], '#625641', 5);
    shape(c, [[24, 32], [38, 32], [42, 49], [22, 49]], ['#7f9e9f', '#c68b72', '#9c9b69'][variant], '#536e70', 1.2);
    line(c, [[24, 36], [18, 46]], '#e9bd8c', 5); line(c, [[38, 36], [45, 44]], '#e9bd8c', 5);
    oval(c, 32, 24, 10, 11, '#edc59b'); oval(c, 41, 26, 3, 3, '#edc59b');
    oval(c, 29, 16, 10, 7, '#81623f');
    oval(c, 32, 14, 16, 4, '#d5af68'); shape(c, [[22, 13], [25, 5], [37, 5], [42, 13]], '#e1bd7a', '#a48c59', 1);
    oval(c, 36, 23, 1.3, 1.5, '#4b5141'); line(c, [[35, 29], [39, 28]], '#b18a69', 1);
    line(c, [[25, 37], [38, 37]], '#b6ccba', 2);
  }, 64, 72);
  texture('fishing-hut', c => {
    shape(c, [[90,134],[122,150],[90,166],[58,150]], '#b6a17b', '#84754f', 1);
    shape(c, [[64,126],[90,139],[90,163],[64,150]], '#d3ac77', '#8a694b');
    shape(c, [[90,139],[117,125],[117,149],[90,163]], '#b88e61', '#8a694b');
    drawShedRoof(c, { walls: [[64,126],[90,139],[117,125]], rise: 8,
      palette: ROOFS.fishing, material: 'boards', gableFill: '#b88e61', wallOutline: '#8a694b' });
    shape(c, [[72,136],[83,142],[83,159],[72,153]], '#665949', '#806147', 1);
    oval(c, 107, 145, 7, 5, '#accbc5');
    line(c, [[103,146],[109,142],[112,145]], '#497c80', 1.5);
  });
  texture('fish-kitchen', c => {
    shape(c, [[90,134],[122,150],[90,166],[58,150]], '#c9ae80', '#90794e', 1);
    shape(c, [[62,116],[90,130],[90,164],[62,150]], '#f1dab0', '#937651');
    shape(c, [[90,130],[118,116],[118,150],[90,164]], '#d9ba8d', '#937651');
    drawGableRoof(c, { walls: [[62,116],[90,130],[118,116]], rise: 25,
      palette: ROOFS.brown, material: 'tiles', gableFill: '#f1dab0', wallOutline: '#937651' });
    chimney(c, 87, 102, 18);
    shape(c, [[69,130],[85,138],[85,153],[69,145]], '#705a46', '#937651', 1);
    line(c, [[67,146],[87,156]], '#9f744d', 4);
    for (let i=0;i<3;i++) line(c, [[71+i*4,145+i*2],[74+i*4,144+i*2]], '#e5b951', 3);
    oval(c, 108, 137, 7, 5, '#9cc9c0');
    line(c, [[104,137],[108,135],[112,138]], '#4e8080', 1.5);
  });
  texture('fish-cargo', c => {
    shape(c, [[4,10],[12,15],[4,20]], '#79a7a4', '#477677', 1);
    oval(c, 18, 15, 9, 5, '#89b6b0');
    oval(c, 22, 14, 1, 1, '#3a5553');
  }, 30, 30);
  texture('fishing-rod', c => {
    line(c, [[4,31],[16,12],[29,5]], '#916643', 2);
    line(c, [[29,5],[34,23]], '#cad9ae', 1);
    oval(c,34,24,2.4,2.4,'#ce705c');
  }, 38, 35);
  texture('logs', c => {
    for (let i = 0; i < 3; i++) {
      line(c, [[8, 20 + i * 5], [28, 10 + i * 5]], '#8f6a40', 6);
      oval(c, 8, 20 + i * 5, 3.5, 3, '#e2bf82'); oval(c, 8, 20 + i * 5, 1.3, 1.3, '#b89561');
    }
  }, 40, 40);
  texture('wheat-sack', c => {
    shape(c, [[10, 32], [7, 16], [14, 10], [26, 12], [31, 29], [25, 35]], '#d9c28b', '#9e8553', 1.2);
    line(c, [[12, 14], [25, 15]], '#a48756', 2);
    line(c, [[20, 29], [19, 19]], '#b48d3f', 1.5);
    line(c, [[19, 24], [15, 21], [19, 24], [23, 20]], '#b48d3f', 1.5);
  }, 40, 40);
  texture('bread-basket', c => {
    oval(c, 19, 18, 15, 9, '#966a43');
    shape(c, [[6, 19], [32, 19], [28, 32], [10, 32]], '#be9360', '#8a6945', 1);
    for (let i = 0; i < 3; i++) {
      oval(c, 11 + i * 8, 17, 5, 6, '#e3af60');
      line(c, [[9 + i * 8, 14], [12 + i * 8, 16]], '#ffdfa0', 1.5);
    }
    line(c, [[12, 23], [12, 30], [19, 30], [19, 23], [26, 23], [26, 30]], '#d5b280', 1);
  }, 40, 40);
  texture('seed-bag', c => {
    oval(c, 23, 24, 9, 11, '#ceae74'); line(c, [[19, 15], [26, 15]], '#95784a', 2);
    for (const [x, y] of [[10, 28], [7, 33], [14, 36]]) oval(c, x, y, 1.5, 1, '#e5c264');
  }, 44, 44);
  texture('sickle', c => {
    line(c, [[13, 35], [25, 19]], '#a77c49', 4);
    c.beginPath(); c.arc(20, 14, 11, -.8, 2.3); c.strokeStyle = '#a8b7aa'; c.lineWidth = 3; c.stroke();
  }, 44, 44);
  texture('baking-paddle', c => {
    line(c, [[10, 37], [24, 18]], '#a77c49', 3);
    oval(c, 28, 14, 9, 6, '#c9a477'); oval(c, 28, 12, 5, 3, '#e3b569');
  }, 44, 44);
  texture('tool', c => {
    line(c, [[12, 34], [29, 10]], '#a77c49', 4);
    shape(c, [[21, 11], [30, 5], [37, 10], [29, 18]], '#a4b5ad', '#61776e', 1.5);
  }, 44, 44);
  texture('stones', c => {
    for (const [x,y] of [[12,24],[25,23],[19,15]]) shape(c, [[x-7,y],[x-4,y-7],[x+3,y-8],[x+7,y-1],[x+2,y+5]], '#c4cec0', '#7e9688', 1.2);
  },40,40);
  texture('apple-basket', c => {
    shape(c,[[6,19],[33,19],[29,33],[10,33]],'#be9360','#8a6945',1);
    for (const [x,y] of [[12,19],[25,19],[19,13]]) { oval(c,x,y,5,5,'#d9674d'); line(c,[[x,y-4],[x+1,y-7]],'#78844a',1.5); }
  },40,40);
  texture('juice-crate', c => {
    for (const x of [12,25]) {
      shape(c,[[x-5,29],[x-5,13],[x-2,9],[x-2,5],[x+2,5],[x+2,9],[x+5,13],[x+5,29]],'#c8d4a3','#7f986d',1);
      shape(c,[[x-3,27],[x-3,17],[x+3,17],[x+3,27]],'#e6ad52','#cba557',.7);
    }
    line(c,[[5,29],[31,29]],'#b48c59',4);
  },40,40);
  texture('pickaxe', c => {
    line(c,[[12,36],[28,12]],'#a77c49',4);
    line(c,[[16,9],[28,12],[36,24]],'#8ba298',4);
  },44,44);
  texture('heart', c => {
    c.beginPath();
    c.moveTo(12, 22);
    c.bezierCurveTo(9, 19, 2, 14, 2, 8);
    c.bezierCurveTo(2, 1, 9, 0, 12, 6);
    c.bezierCurveTo(15, 0, 22, 1, 22, 8);
    c.bezierCurveTo(22, 14, 15, 19, 12, 22);
    c.closePath();
    c.fillStyle = '#cb6058'; c.fill();
    c.strokeStyle = '#fff9e8'; c.lineWidth = 2; c.stroke();
  }, 24, 24);
  texture('flower', c => {
    line(c, [[14, 29], [14, 14]], '#739557', 2);
    oval(c, 18, 23, 4, 2, '#95af70');
    for (let i = 0; i < 5; i++) oval(c, 14 + Math.cos(i * Math.PI * 2 / 5) * 4, 13 + Math.sin(i * Math.PI * 2 / 5) * 4, 3, 3, '#e7c67e');
    oval(c, 14, 13, 2.5, 2.5, '#b6944f');
  }, 30, 34);
}
