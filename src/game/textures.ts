import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodDeck: THREE.CanvasTexture;
  weatheredSteel: THREE.CanvasTexture;
  auroraGreen: THREE.CanvasTexture;
  crimsonArmor: THREE.CanvasTexture;
  metroBlue: THREE.CanvasTexture;
  wastelandGround: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  lightHalo: THREE.CanvasTexture;
  lightBeam: THREE.CanvasTexture;
  buildSlotTile: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function makePixelTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createProceduralTextures(_maxAnisotropy: number): ProceduralTextureSet {
  // 1. Pixel Wood Plank Deck (64x64)
  const [woodCanvas, wctx] = makeCanvas(64, 64);
  const woodShades = ['#6a482c', '#593b23', '#735032', '#4f331e'];
  for (let row = 0; row < 8; row++) {
    const y = row * 8;
    wctx.fillStyle = woodShades[row % woodShades.length];
    wctx.fillRect(0, y, 64, 7);
    wctx.fillStyle = '#26180d';
    wctx.fillRect(0, y + 7, 64, 1);
    for (let x = 0; x < 64; x += 4) {
      if ((x + row * 7) % 12 === 0) {
        wctx.fillStyle = '#3c2614';
        wctx.fillRect(x, y + 2, 3, 1);
      }
    }
  }
  const woodDeck = makePixelTexture(woodCanvas, 1, 2);

  // 2. Pixel Weathered Gunmetal Steel (64x64)
  const [steelCanvas, sctx] = makeCanvas(64, 64);
  sctx.fillStyle = '#3a4048';
  sctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const n = Math.sin(x * 1.7 + y * 2.3);
      if (n > 0.65) {
        sctx.fillStyle = '#5f4331'; // rust pixel
        sctx.fillRect(x, y, 2, 2);
      } else if (n < -0.7) {
        sctx.fillStyle = '#25292e';
        sctx.fillRect(x, y, 2, 2);
      }
    }
  }
  sctx.fillStyle = '#1f2328';
  sctx.fillRect(0, 31, 64, 2);
  sctx.fillRect(31, 0, 2, 64);
  sctx.fillStyle = '#737c87';
  for (let r = 4; r < 64; r += 8) {
    sctx.fillRect(r, 3, 2, 2);
    sctx.fillRect(r, 35, 2, 2);
  }
  const weatheredSteel = makePixelTexture(steelCanvas);

  // 3. Metro Aurora Oxidized Soviet Green + Rust (64x64)
  const [greenCanvas, gctx] = makeCanvas(64, 64);
  gctx.fillStyle = '#4e6b58';
  gctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const h = Math.sin(x * 0.9 + y * 1.4) + Math.cos(x * 2.1 - y);
      if (h > 0.85) {
        gctx.fillStyle = '#7c472c'; // heavy rust streak
        gctx.fillRect(x, y, 2, 4);
      } else if (h < -0.9) {
        gctx.fillStyle = '#384d40';
        gctx.fillRect(x, y, 2, 2);
      }
    }
  }
  gctx.fillStyle = '#2b362f';
  gctx.fillRect(0, 0, 64, 2);
  gctx.fillRect(0, 32, 64, 2);
  const auroraGreen = makePixelTexture(greenCanvas);

  // 4. Metro Aurora Heavy Crimson Plow Armor (64x64)
  const [redCanvas, rctx] = makeCanvas(64, 64);
  rctx.fillStyle = '#99342a';
  rctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const h = Math.sin(x * 1.3 - y * 0.8) + Math.cos(y * 1.9);
      if (h > 1.05) {
        rctx.fillStyle = '#595f66'; // chipped bare steel scratch
        rctx.fillRect(x, y, 4, 2);
      } else if (h < -1.1) {
        rctx.fillStyle = '#68211b'; // dark grime
        rctx.fillRect(x, y, 2, 2);
      }
    }
  }
  rctx.fillStyle = '#451a17';
  rctx.fillRect(0, 62, 64, 2);
  const crimsonArmor = makePixelTexture(redCanvas);

  // 5. Metro Blue Passenger Car Steel (64x64)
  const [blueCanvas, bctx] = makeCanvas(64, 64);
  bctx.fillStyle = '#2d5378';
  bctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      if (Math.sin(x * 1.8 + y * 1.1) > 0.95) {
        bctx.fillStyle = '#6f422b';
        bctx.fillRect(x, y, 2, 2);
      }
    }
  }
  bctx.fillStyle = '#1b344d';
  bctx.fillRect(0, 30, 64, 2);
  const metroBlue = makePixelTexture(blueCanvas);

  // 6. Rich Overgrown Wasteland Ground (128x128 pixel-art moss, grass, dirt, gravel)
  const [grCanvas, grctx] = makeCanvas(128, 128);
  grctx.fillStyle = '#36332a';
  grctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const n = Math.sin(x * 0.19) * Math.cos(y * 0.21) + Math.sin((x + y) * 0.37) * 0.5;
      if (n > 0.45) {
        grctx.fillStyle = n > 0.8 ? '#4c5e35' : '#3d4d2c'; // moss & overgrown grass patches
        grctx.fillRect(x, y, 2, 2);
      } else if (n < -0.55) {
        grctx.fillStyle = '#292620'; // dark wet earth
        grctx.fillRect(x, y, 2, 2);
      } else if ((x * 13 + y * 29) % 41 === 0) {
        grctx.fillStyle = '#524b3f'; // pebble pixel
        grctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const wastelandGround = makePixelTexture(grCanvas, 20, 20);

  // 7. Pixel Hazard Stripe (32x32)
  const [hazCanvas, hctx] = makeCanvas(32, 32);
  hctx.fillStyle = '#eab308';
  hctx.fillRect(0, 0, 32, 32);
  hctx.fillStyle = '#18181b';
  for (let i = -32; i < 64; i += 8) {
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + 4, 0);
    hctx.lineTo(i - 12, 32);
    hctx.lineTo(i - 16, 32);
    hctx.closePath();
    hctx.fill();
  }
  const hazardStripe = makePixelTexture(hazCanvas);

  // 8. Pixel-Crisp Contact Shadow (64x64)
  const [shCanvas, shctx] = makeCanvas(64, 64);
  const grad = shctx.createRadialGradient(32, 32, 4, 32, 32, 28);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.magFilter = THREE.NearestFilter;
  contactShadow.minFilter = THREE.NearestFilter;

  // 9. Soft Helium Light Halo (64x64 radial halation falloff)
  const [haloCanvas, haloCtx] = makeCanvas(64, 64);
  haloCtx.imageSmoothingEnabled = true;
  const hGrad = haloCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  hGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  hGrad.addColorStop(0.22, 'rgba(255, 245, 225, 0.72)');
  hGrad.addColorStop(0.55, 'rgba(255, 225, 175, 0.24)');
  hGrad.addColorStop(1, 'rgba(255, 210, 140, 0.0)');
  haloCtx.fillStyle = hGrad;
  haloCtx.fillRect(0, 0, 64, 64);
  const lightHalo = new THREE.CanvasTexture(haloCanvas);
  lightHalo.colorSpace = THREE.SRGBColorSpace;
  lightHalo.magFilter = THREE.LinearFilter;
  lightHalo.minFilter = THREE.LinearFilter;

  // 10. Volumetric Light Beam Gradient (32x128)
  const [beamCanvas, beamCtx] = makeCanvas(32, 128);
  beamCtx.imageSmoothingEnabled = true;
  const bGrad = beamCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
  bGrad.addColorStop(0.25, 'rgba(255, 246, 225, 0.36)');
  bGrad.addColorStop(0.7, 'rgba(255, 232, 195, 0.12)');
  bGrad.addColorStop(1, 'rgba(255, 220, 175, 0.0)');
  beamCtx.fillStyle = bGrad;
  beamCtx.fillRect(0, 0, 32, 128);
  const lightBeam = new THREE.CanvasTexture(beamCanvas);
  lightBeam.colorSpace = THREE.SRGBColorSpace;
  lightBeam.magFilter = THREE.LinearFilter;
  lightBeam.minFilter = THREE.LinearFilter;

  // 11. Blueprint Slot Grid Tile (64x64 crisp hollow border + corner ticks)
  const [slotCanvas, slctx] = makeCanvas(64, 64);
  slctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  slctx.fillRect(2, 2, 60, 60);
  slctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  slctx.fillRect(2, 2, 60, 2);
  slctx.fillRect(2, 60, 60, 2);
  slctx.fillRect(2, 2, 2, 60);
  slctx.fillRect(60, 2, 2, 60);
  // Corner reinforcement ticks
  slctx.fillRect(4, 4, 8, 3);
  slctx.fillRect(4, 4, 3, 8);
  slctx.fillRect(52, 4, 8, 3);
  slctx.fillRect(57, 4, 3, 8);
  slctx.fillRect(4, 57, 8, 3);
  slctx.fillRect(4, 52, 3, 8);
  slctx.fillRect(52, 57, 8, 3);
  slctx.fillRect(57, 52, 3, 8);
  const buildSlotTile = makePixelTexture(slotCanvas);

  return {
    woodDeck,
    weatheredSteel,
    auroraGreen,
    crimsonArmor,
    metroBlue,
    wastelandGround,
    hazardStripe,
    contactShadow,
    lightHalo,
    lightBeam,
    buildSlotTile,
    dispose: () => {
      woodDeck.dispose();
      weatheredSteel.dispose();
      auroraGreen.dispose();
      crimsonArmor.dispose();
      metroBlue.dispose();
      wastelandGround.dispose();
      hazardStripe.dispose();
      contactShadow.dispose();
      lightHalo.dispose();
      lightBeam.dispose();
      buildSlotTile.dispose();
    },
  };
}
