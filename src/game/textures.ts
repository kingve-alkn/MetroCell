import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodDeck: THREE.CanvasTexture;
  woodDeckBump: THREE.CanvasTexture;
  weatheredSteel: THREE.CanvasTexture;
  weatheredSteelBump: THREE.CanvasTexture;
  weatheredSteelRoughness: THREE.CanvasTexture;
  auroraGreen: THREE.CanvasTexture;
  crimsonArmor: THREE.CanvasTexture;
  metroBlue: THREE.CanvasTexture;
  wastelandGround: THREE.CanvasTexture;
  wastelandGroundBump: THREE.CanvasTexture;
  ballastTex: THREE.CanvasTexture;
  ballastBump: THREE.CanvasTexture;
  asphaltRoad: THREE.CanvasTexture;
  tireRut: THREE.CanvasTexture;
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

function makePixelTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createProceduralTextures(_maxAnisotropy: number): ProceduralTextureSet {
  // 1. Tactile Wood Plank Deck (128x128) + matching Bump Map
  const [woodCanvas, wctx] = makeCanvas(128, 128);
  const [woodBumpCanvas, wbctx] = makeCanvas(128, 128);
  const woodShades = ['#6f4c2f', '#5a3c24', '#795434', '#4e331d', '#65442a'];
  for (let row = 0; row < 16; row++) {
    const y = row * 8;
    wctx.fillStyle = woodShades[row % woodShades.length];
    wctx.fillRect(0, y, 128, 7);
    wbctx.fillStyle = '#c8c8c8';
    wbctx.fillRect(0, y, 128, 7);

    // Beveled plank seam
    wctx.fillStyle = '#22150b';
    wctx.fillRect(0, y + 7, 128, 1);
    wbctx.fillStyle = '#181818';
    wbctx.fillRect(0, y + 7, 128, 1);

    // Plank butt-joint & nail heads
    const jointX = (row * 37) % 112 + 8;
    wctx.fillStyle = '#26180d';
    wctx.fillRect(jointX, y, 1, 7);
    wbctx.fillStyle = '#202020';
    wbctx.fillRect(jointX, y, 1, 7);
    wctx.fillStyle = '#33363b';
    wctx.fillRect(jointX + 3, y + 2, 1, 1);
    wctx.fillRect(jointX + 3, y + 5, 1, 1);

    // Subtle grain & weathering knots
    for (let x = 0; x < 128; x += 2) {
      const grain = Math.sin(x * 0.25 + row * 1.9);
      if (grain > 0.72) {
        wctx.fillStyle = '#3c2614';
        wctx.fillRect(x, y + 2 + (x % 3), 4, 1);
        wbctx.fillStyle = '#909090';
        wbctx.fillRect(x, y + 2 + (x % 3), 4, 1);
      } else if (grain < -0.78) {
        wctx.fillStyle = '#8b6340';
        wctx.fillRect(x, y + 1 + (x % 4), 3, 1);
        wbctx.fillStyle = '#e4e4e4';
        wbctx.fillRect(x, y + 1 + (x % 4), 3, 1);
      }
    }
  }
  const woodDeck = makePixelTexture(woodCanvas, 1, 2, true);
  const woodDeckBump = makePixelTexture(woodBumpCanvas, 1, 2, false);

  // 2. Weathered Riveted Gunmetal Steel (128x128) + Bump + Roughness Maps
  const [steelCanvas, sctx] = makeCanvas(128, 128);
  const [steelBumpCanvas, sbctx] = makeCanvas(128, 128);
  const [steelRoughCanvas, srctx] = makeCanvas(128, 128);

  sctx.fillStyle = '#3d444d';
  sctx.fillRect(0, 0, 128, 128);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 128, 128);
  srctx.fillStyle = '#787878'; // semi-gloss worn steel
  srctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const n = Math.sin(x * 0.35 + y * 0.41) + Math.cos(x * 0.8 - y * 0.55) * 0.6;
      if (n > 0.72) {
        // Matte flaky rust patch
        sctx.fillStyle = n > 1.05 ? '#6e3d26' : '#573c2c';
        sctx.fillRect(x, y, 2, 4);
        sbctx.fillStyle = '#525252';
        sbctx.fillRect(x, y, 2, 4);
        srctx.fillStyle = '#e8e8e8'; // rust is very matte!
        srctx.fillRect(x, y, 2, 4);
      } else if (n < -0.82) {
        // Dark oil grime / soot
        sctx.fillStyle = '#23272d';
        sctx.fillRect(x, y, 2, 2);
        srctx.fillStyle = '#505050'; // oily sheen
        srctx.fillRect(x, y, 2, 2);
      } else if ((x * 11 + y * 7) % 53 === 0) {
        // Bright bare-metal scratch
        sctx.fillStyle = '#87919e';
        sctx.fillRect(x, y, 4, 1);
        sbctx.fillStyle = '#404040';
        sbctx.fillRect(x, y, 4, 1);
        srctx.fillStyle = '#262626'; // shiny bare edge!
        srctx.fillRect(x, y, 4, 1);
      }
    }
  }
  // Welded armor panel seams
  sctx.fillStyle = '#1b1f24';
  sbctx.fillStyle = '#222222';
  for (const pos of [0, 63, 126]) {
    sctx.fillRect(0, pos, 128, 2);
    sctx.fillRect(pos, 0, 2, 128);
    sbctx.fillRect(0, pos, 128, 2);
    sbctx.fillRect(pos, 0, 2, 128);
  }
  // Raised steel rivets along seams
  for (let r = 6; r < 128; r += 10) {
    for (const row of [4, 59, 67, 122]) {
      sctx.fillStyle = '#7e8894';
      sctx.fillRect(r, row, 2, 2);
      sctx.fillStyle = '#1e2226';
      sctx.fillRect(r + 1, row + 1, 1, 1);
      sbctx.fillStyle = '#f2f2f2';
      sbctx.fillRect(r, row, 2, 2);
      srctx.fillStyle = '#383838';
      srctx.fillRect(r, row, 2, 2);
    }
  }
  const weatheredSteel = makePixelTexture(steelCanvas, 1, 1, true);
  const weatheredSteelBump = makePixelTexture(steelBumpCanvas, 1, 1, false);
  const weatheredSteelRoughness = makePixelTexture(steelRoughCanvas, 1, 1, false);

  // 3. Metro Oxidized Soviet Olive Green + Rust Streaks (128x128)
  const [greenCanvas, gctx] = makeCanvas(128, 128);
  gctx.fillStyle = '#4c6754';
  gctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const h = Math.sin(x * 0.45 + y * 0.7) + Math.cos(x * 1.05 - y * 0.5);
      if (h > 0.85) {
        gctx.fillStyle = '#7b462a';
        gctx.fillRect(x, y, 2, 6);
      } else if (h < -0.9) {
        gctx.fillStyle = '#364b3e';
        gctx.fillRect(x, y, 2, 2);
      }
    }
  }
  gctx.fillStyle = '#27322b';
  gctx.fillRect(0, 0, 128, 2);
  gctx.fillRect(0, 64, 128, 2);
  for (let r = 8; r < 128; r += 12) {
    gctx.fillStyle = '#758279';
    gctx.fillRect(r, 4, 2, 2);
    gctx.fillRect(r, 68, 2, 2);
  }
  const auroraGreen = makePixelTexture(greenCanvas);

  // 4. Heavy Crimson Plow Armor (128x128)
  const [redCanvas, rctx] = makeCanvas(128, 128);
  rctx.fillStyle = '#99342a';
  rctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const h = Math.sin(x * 0.65 - y * 0.4) + Math.cos(y * 0.95);
      if (h > 1.0) {
        rctx.fillStyle = '#626870';
        rctx.fillRect(x, y, 4, 2);
      } else if (h < -1.05) {
        rctx.fillStyle = '#631d17';
        rctx.fillRect(x, y, 2, 3);
      }
    }
  }
  rctx.fillStyle = '#3d1512';
  rctx.fillRect(0, 62, 128, 3);
  rctx.fillRect(0, 125, 128, 3);
  const crimsonArmor = makePixelTexture(redCanvas);

  // 5. Metro Blue Passenger Car Steel (128x128)
  const [blueCanvas, bctx] = makeCanvas(128, 128);
  bctx.fillStyle = '#2d5378';
  bctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      if (Math.sin(x * 0.9 + y * 0.55) > 0.92) {
        bctx.fillStyle = '#6f422b';
        bctx.fillRect(x, y, 2, 5);
      }
    }
  }
  bctx.fillStyle = '#1b344d';
  bctx.fillRect(0, 60, 128, 3);
  const metroBlue = makePixelTexture(blueCanvas);

  // 6. Rich Overgrown Wasteland Ground (128x128) + Soil Micro-Bump
  const [grCanvas, grctx] = makeCanvas(128, 128);
  const [grBumpCanvas, grbctx] = makeCanvas(128, 128);
  grctx.fillStyle = '#36332a';
  grctx.fillRect(0, 0, 128, 128);
  grbctx.fillStyle = '#707070';
  grbctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const n = Math.sin(x * 0.19) * Math.cos(y * 0.21) + Math.sin((x + y) * 0.37) * 0.5;
      if (n > 0.45) {
        grctx.fillStyle = n > 0.8 ? '#4c5e35' : '#3d4d2c';
        grctx.fillRect(x, y, 2, 2);
        grbctx.fillStyle = n > 0.8 ? '#b8b8b8' : '#969696';
        grbctx.fillRect(x, y, 2, 2);
      } else if (n < -0.55) {
        grctx.fillStyle = '#292620';
        grctx.fillRect(x, y, 2, 2);
        grbctx.fillStyle = '#383838';
        grbctx.fillRect(x, y, 2, 2);
      } else if ((x * 13 + y * 29) % 41 === 0) {
        grctx.fillStyle = '#5a5347';
        grctx.fillRect(x, y, 2, 2);
        grbctx.fillStyle = '#dedede';
        grbctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const wastelandGround = makePixelTexture(grCanvas, 38, 38, true);
  const wastelandGroundBump = makePixelTexture(grBumpCanvas, 38, 38, false);

  // 7. Crushed Granite Railway Ballast Gravel (64x64) + Bump
  const [balCanvas, balCtx] = makeCanvas(64, 64);
  const [balBumpCanvas, balbCtx] = makeCanvas(64, 64);
  balCtx.fillStyle = '#37332e';
  balCtx.fillRect(0, 0, 64, 64);
  balbCtx.fillStyle = '#606060';
  balbCtx.fillRect(0, 0, 64, 64);
  const stoneColors = ['#4d4841', '#2f2b27', '#5a544c', '#3e3a34', '#666057'];
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const h = (x * 17 + y * 31 + ((x ^ y) * 7)) & 255;
      if (h % 3 === 0) {
        balCtx.fillStyle = stoneColors[h % stoneColors.length];
        balCtx.fillRect(x, y, 2, 2);
        balbCtx.fillStyle = h > 160 ? '#dcdcdc' : h > 90 ? '#989898' : '#3a3a3a';
        balbCtx.fillRect(x, y, 2, 2);
      }
    }
  }
  const ballastTex = makePixelTexture(balCanvas, 2, 42, true);
  const ballastBump = makePixelTexture(balBumpCanvas, 2, 42, false);

  // 8. Cracked Asphalt Access Road (64x64)
  const [roadCanvas, rdCtx] = makeCanvas(64, 64);
  rdCtx.fillStyle = '#2d2f33';
  rdCtx.fillRect(0, 0, 64, 64);
  // Subtle sandy shoulder grit
  rdCtx.fillStyle = '#4c463c';
  rdCtx.fillRect(0, 0, 6, 64);
  rdCtx.fillRect(58, 0, 6, 64);
  // Faded yellow dashed center line
  rdCtx.fillStyle = '#b48a34';
  rdCtx.fillRect(30, 6, 4, 18);
  rdCtx.fillRect(30, 38, 4, 18);
  // Cracks
  rdCtx.fillStyle = '#18191b';
  for (let i = 0; i < 14; i++) {
    const cx = (i * 19) % 52 + 6;
    const cy = (i * 23) % 58;
    rdCtx.fillRect(cx, cy, 3, 1);
    rdCtx.fillRect(cx + 2, cy + 1, 2, 1);
  }
  const asphaltRoad = makePixelTexture(roadCanvas, 1, 8, true);

  // 9. Fading Tire / Tread Rut Decal (32x32 transparent)
  const [rutCanvas, rutCtx] = makeCanvas(32, 32);
  rutCtx.clearRect(0, 0, 32, 32);
  rutCtx.fillStyle = 'rgba(20, 18, 14, 0.52)';
  rutCtx.fillRect(3, 0, 6, 32);
  rutCtx.fillRect(23, 0, 6, 32);
  rutCtx.fillStyle = 'rgba(10, 9, 7, 0.35)';
  for (let y = 0; y < 32; y += 6) {
    rutCtx.fillRect(3, y, 6, 2);
    rutCtx.fillRect(23, y, 6, 2);
  }
  const tireRut = new THREE.CanvasTexture(rutCanvas);
  tireRut.colorSpace = THREE.SRGBColorSpace;
  tireRut.magFilter = THREE.LinearFilter;
  tireRut.minFilter = THREE.LinearFilter;

  // 10. Pixel Hazard Stripe (32x32)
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

  // 11. Contact Shadow (64x64)
  const [shCanvas, shctx] = makeCanvas(64, 64);
  const grad = shctx.createRadialGradient(32, 32, 4, 32, 32, 28);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.magFilter = THREE.NearestFilter;
  contactShadow.minFilter = THREE.NearestFilter;

  // 12. Soft Light Halo (64x64 radial halation falloff)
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

  // 13. Volumetric Light Beam Gradient (32x128)
  const [beamCanvas, beamCtx] = makeCanvas(32, 128);
  beamCtx.imageSmoothingEnabled = true;
  const bGrad = beamCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
  bGrad.addColorStop(0.25, 'rgba(255, 246, 225, 0.36)');
  bGrad.addColorStop(0.7, 'rgba(255, 232, 195, 0.12)');
  bGrad.addColorStop(1, 'rgba(255, 220, 175, 0.0)');
  beamCtx.fillStyle = bGrad;
  beamCtx.fillRect(0, 0, 32, 128);
  const lightBeam = new THREE.CanvasTexture(beamCanvas);
  lightBeam.colorSpace = THREE.SRGBColorSpace;
  lightBeam.magFilter = THREE.LinearFilter;
  lightBeam.minFilter = THREE.LinearFilter;

  // 14. Blueprint Slot Grid Tile (64x64)
  const [slotCanvas, slctx] = makeCanvas(64, 64);
  slctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  slctx.fillRect(2, 2, 60, 60);
  slctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  slctx.fillRect(2, 2, 60, 2);
  slctx.fillRect(2, 60, 60, 2);
  slctx.fillRect(2, 2, 2, 60);
  slctx.fillRect(60, 2, 2, 60);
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
    woodDeckBump,
    weatheredSteel,
    weatheredSteelBump,
    weatheredSteelRoughness,
    auroraGreen,
    crimsonArmor,
    metroBlue,
    wastelandGround,
    wastelandGroundBump,
    ballastTex,
    ballastBump,
    asphaltRoad,
    tireRut,
    hazardStripe,
    contactShadow,
    lightHalo,
    lightBeam,
    buildSlotTile,
    dispose: () => {
      woodDeck.dispose();
      woodDeckBump.dispose();
      weatheredSteel.dispose();
      weatheredSteelBump.dispose();
      weatheredSteelRoughness.dispose();
      auroraGreen.dispose();
      crimsonArmor.dispose();
      metroBlue.dispose();
      wastelandGround.dispose();
      wastelandGroundBump.dispose();
      ballastTex.dispose();
      ballastBump.dispose();
      asphaltRoad.dispose();
      tireRut.dispose();
      hazardStripe.dispose();
      contactShadow.dispose();
      lightHalo.dispose();
      lightBeam.dispose();
      buildSlotTile.dispose();
    },
  };
}
