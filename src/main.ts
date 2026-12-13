import Phaser from 'phaser';
import { VillageScene } from './scene';
import './style.css';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  transparent: true,
  antialias: true,
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  scene: [VillageScene],
  input: { mouse: { preventDefaultWheel: true } },
  banner: false,
});
