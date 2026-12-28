// Assembles one level's landscape and advances wind, light and weather.
import * as THREE from 'three';
import { G } from '../gfx/globals.js';
import { Land } from './land.js';
import { Ground } from './ground.js';
import { Water } from './water.js';
import { Sky } from './sky.js';
import { Plants } from './plants.js';
import { Stones } from './stone.js';
import { Buildings } from './buildings.js';
import { Details } from './details.js';
import { damp } from '../core.js';
import { SEASONS } from '../levels/seasons.js';

export class World {
  constructor(level, quality) {
    this.level = level;
    this.land = new Land(level);
    G.uSnow.value = SEASONS[level.season || 'summer'].snow || 0;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 1, 1000); // only switches USE_FOG on, see globals.js
    this.sky = new Sky(quality);
    this.sky.path = level.sun;
    const L = this.land, mid = level.goal;
    this.sky.mistBase = level.coast ? 1 : Math.min(L.height(mid.x, mid.z), L.height(...level.dog)) - 2.5;
    this.ground = new Ground(L, quality);
    this.water = new Water(L, this.ground, this.sky, quality);
    this.plants = new Plants(L);
    this.stones = new Stones(L);
    this.buildings = new Buildings(L);
    this.details = new Details(L);
    this.scene.add(this.sky.group, this.ground.group, this.water.group, this.plants.group, this.stones.group, this.buildings.group, this.details.group);
    this.setMood(0);
    G.uWind.value.z = this.sky.wind;
  }

  setMood(t) {
    this.mood = t;
    const m = this.level.moods;
    const f = Math.min(t, 0.9999) * (m.length - 1), i = Math.floor(f);
    this.sky.blend(m[i], m[Math.min(i + 1, m.length - 1)], f - i);
    this.water.uniforms.uSea.value.copy(this.sky.now.sea);
    this.ground.uniforms.uDew.value = m[0] === 'mist' ? 1 - t * 0.85 : 0;
    G.uWet.value += ((this.sky.now.rain > 0.3 ? 1 : 0) - G.uWet.value) * 0.02;
  }

  /** dogs: whom the gate has to wait for. */
  update(dt, dogs = []) {
    G.uTime.value += dt;
    const w = G.uWind.value;
    w.z += (this.sky.wind - w.z) * damp(0.5, dt);
    G.uWindT.value += dt * (0.55 + w.z);
    this.ground.update(dt);
    this.buildings.update(dt, dogs);
    this.details.update(dt);
  }

  dispose() {
    this.scene.traverse((o) => { // geometry shared between levels simply uploads again
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      o.skeleton?.dispose();
    });
    for (const k of ['tDirt', 'tCover', 'tPaint', 'tBloom', 'tHeight', 'tWater', 'tTrail']) this.ground.uniforms[k].value.dispose();
    this.water.uniforms.tShore?.value.dispose();
    this.sky.sun.dispose();
  }
}
