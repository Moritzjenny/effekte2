// Das Logo als Textur für LED-Wand und Projektionen: Rot = Schriftzug, Grün = Stern.
import * as THREE from 'three';
import logo from '../assets/logo-paths.json';

export const LOGO_ASPECT = logo.width / logo.height;

export function makeLogoTexture(width = 1024) {
  const scale = width / logo.width;
  const height = Math.max(2, Math.round(logo.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, width, height);
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = '#f00';
  g.fill(new Path2D(logo.word), 'evenodd');
  g.fillStyle = '#0f0';
  g.fill(new Path2D(logo.star), 'evenodd');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
