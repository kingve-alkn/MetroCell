import * as THREE from 'three';
import { BuildingType, CarType, ObstacleKind, TrainEra, VehicleKind } from './types';
import { ProceduralTextureSet } from './textures';

export interface AnimatedLocomotive {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  rods: THREE.Object3D[];
  smokeOrigin: THREE.Vector3;
  emissiveParts: THREE.MeshStandardMaterial[];
  headlightBeamMats: THREE.Material[];
}

export interface ArticulatedCharacter {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  weaponMesh: THREE.Group;
  hitMaterials: THREE.MeshStandardMaterial[];
  shadowMesh: THREE.Mesh;
}

export const TRACK_GAUGE = 3.1;
export const CAR_WIDTH = 4.8;
export const CAR_LENGTH = 12.0;
export const CAR_GAP = 1.4;
export const CAR_DECK_Y = 0.92;
export const LOCO_Z = 3.0;
export const LOCO_LENGTH = 13.8;

export function getCarCenterZ(carIndex: number): number {
  return -5.1 - CAR_LENGTH / 2 - carIndex * (CAR_LENGTH + CAR_GAP);
}

function makeWheelPair(radius: number, redSpokes = false, trackGauge = TRACK_GAUGE): THREE.Group {
  const pair = new THREE.Group();
  const axleMat = new THREE.MeshStandardMaterial({
    color: 0x22262a,
    metalness: 0.8,
    roughness: 0.4,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: redSpokes ? 0x8b231d : 0x1d2024,
    metalness: 0.65,
    roughness: 0.42,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x717882,
    metalness: 0.88,
    roughness: 0.25,
  });

  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, trackGauge + 0.34, 8),
    axleMat,
  );
  axle.rotation.z = Math.PI / 2;
  pair.add(axle);

  [-trackGauge / 2, trackGauge / 2].forEach((xPos) => {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.24, 10),
      wheelMat,
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.x = xPos;
    wheel.castShadow = true;
    pair.add(wheel);

    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.08, radius + 0.08, 0.06, 10),
      rimMat,
    );
    flange.rotation.z = Math.PI / 2;
    flange.position.x = xPos > 0 ? xPos - 0.11 : xPos + 0.11;
    pair.add(flange);
  });

  return pair;
}

function makeRedStarMesh(): THREE.Mesh {
  const shape = new THREE.Shape();
  const outerR = 0.42;
  const innerR = 0.17;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(ang) * r;
    const y = Math.sin(ang) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
  const mat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  return new THREE.Mesh(geo, mat);
}

function makeHangingTire(steelMat: THREE.Material): THREE.Mesh {
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.92,
    metalness: 0.05,
  });
  const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 6, 10), tireMat);
  tire.rotation.y = Math.PI / 2;
  void steelMat;
  return tire;
}

function makeHeliumHalo(
  textures: ProceduralTextureSet,
  colorHex: number,
  scale: number,
  opacity = 0.65,
): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: textures.lightHalo,
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  mat.userData.baseOpacity = opacity;
  sprite.userData.baseOpacity = opacity;
  return sprite;
}

function makeVolumetricBeam(
  textures: ProceduralTextureSet,
  colorHex: number,
  topRadius: number,
  bottomRadius: number,
  length: number,
  opacity = 0.24,
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, length, 14, 1, true);
  // Shift cylinder so origin is at the top (narrow lens end) extending down along -Y
  geo.translate(0, -length / 2, 0);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.lightBeam,
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mat.userData.baseOpacity = opacity;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.baseOpacity = opacity;
  return mesh;
}

export function buildLocomotive(
  era: TrainEra,
  textures: ProceduralTextureSet,
  hasCowcatcher = false,
): AnimatedLocomotive {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const rods: THREE.Object3D[] = [];
  const emissiveParts: THREE.MeshStandardMaterial[] = [];
  const headlightBeamMats: THREE.Material[] = [];

  const darkIron = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x2c3138,
    metalness: 0.72,
    roughness: 0.5,
  });
  const greenHull = new THREE.MeshStandardMaterial({
    map: textures.auroraGreen,
    metalness: 0.45,
    roughness: 0.62,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    map: textures.crimsonArmor,
    metalness: 0.52,
    roughness: 0.52,
  });
  const blueTarpMat = new THREE.MeshStandardMaterial({
    map: textures.metroBlue,
    roughness: 0.85,
    metalness: 0.1,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    color: 0x8a6440,
    roughness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.85,
    roughness: 0.3,
  });

  const cabGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  emissiveParts.push(cabGlowMat);

  // Heavy Chassis Frame & Walkways
  const chassisWidth = era === 'electric' ? 5.6 : 4.2;
  const chassisLen = era === 'steam' ? 15.8 : era === 'electric' ? 16.0 : LOCO_LENGTH;
  const chassisZ = era === 'steam' ? 4.0 : era === 'electric' ? 4.1 : LOCO_Z;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(chassisWidth, 0.56, chassisLen), darkIron);
  chassis.position.set(0, 0.72, chassisZ);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Front & Rear Buffer Beams + Dual Buffers + Center Coupler
  const frontBeamZ = era === 'steam' ? 11.8 : era === 'electric' ? 12.0 : 9.9;
  [frontBeamZ, -3.9].forEach((bz) => {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(chassisWidth + 0.15, 0.48, 0.34),
      era === 'diesel' ? darkIron : crimsonMat,
    );
    beam.position.set(0, 0.74, bz);
    group.add(beam);
    const bufOff = era === 'electric' ? 1.9 : 1.32;
    [-bufOff, bufOff].forEach((bx) => {
      const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.4, 8), darkIron);
      buf.rotation.x = Math.PI / 2;
      buf.position.set(bx, 0.74, bz + (bz > 0 ? 0.25 : -0.25));
      group.add(buf);
    });
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.52), darkIron);
    coupler.position.set(0, 0.68, bz + (bz > 0 ? 0.32 : -0.32));
    group.add(coupler);
  });

  let smokeOrigin = new THREE.Vector3(0, 4.9, 10.0);

  if (era === 'steam') {
    // === ERA 1: AMERICAN "BIG BOY" 4-8-8-4 ARTICULATED STEAM GIANT ===
    const bigBoyBlack = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0x1a1d22,
      metalness: 0.68,
      roughness: 0.52,
    });
    const graphiteMat = new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      metalness: 0.78,
      roughness: 0.38,
    });
    const stripeYellow = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      metalness: 0.25,
      roughness: 0.65,
    });

    // Articulated 4-8-8-4 Wheel Arrangement (2 trailing + 4 drivers + 4 drivers + 1 pilot)
    const bbWheels: Array<{ z: number; r: number; red: boolean }> = [
      { z: -2.8, r: 0.42, red: false },
      { z: -1.6, r: 0.42, red: false },
      { z: -0.1, r: 0.66, red: false },
      { z: 1.25, r: 0.66, red: false },
      { z: 2.6, r: 0.66, red: false },
      { z: 3.95, r: 0.66, red: false },
      { z: 5.7, r: 0.66, red: false },
      { z: 7.05, r: 0.66, red: false },
      { z: 8.4, r: 0.66, red: false },
      { z: 9.75, r: 0.66, red: false },
      { z: 11.05, r: 0.38, red: false },
    ];
    bbWheels.forEach((w) => {
      const wp = makeWheelPair(w.r, w.red);
      wp.position.set(0, w.r, w.z);
      group.add(wp);
      wheels.push(wp);
    });

    // Twin articulated steam cylinder pairs & long steel siderods
    [-1.88, 1.88].forEach((sideX) => {
      [4.95, 10.65].forEach((cz) => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.45, 10), graphiteMat);
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(sideX, 0.85, cz);
        cyl.castShadow = true;
        group.add(cyl);
      });
      // Rear driver rod
      const rodRear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 4.4), graphiteMat);
      rodRear.position.set(sideX, 0.68, 1.92);
      group.add(rodRear);
      rods.push(rodRear);
      // Front driver rod
      const rodFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 4.4), graphiteMat);
      rodFront.position.set(sideX, 0.68, 7.72);
      group.add(rodFront);
      rods.push(rodFront);

      // Running boards with iconic thin Union Pacific yellow stripe
      const walk = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 12.2), bigBoyBlack);
      walk.position.set(sxOrSide(sideX), 1.48, 5.2);
      group.add(walk);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 12.2), stripeYellow);
      stripe.position.set(sideX + (sideX > 0 ? 0.25 : -0.25), 1.5, 5.2);
      group.add(stripe);
      const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 11.4, 6), brassMat);
      handrail.rotation.x = Math.PI / 2;
      handrail.position.set(sideX * 0.82, 2.75, 5.3);
      group.add(handrail);
    });

    function sxOrSide(v: number) {
      return v > 0 ? 1.88 : -1.88;
    }

    // Extra-long heavy Big Boy boiler + banded rivets
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.58, 11.4, 16), bigBoyBlack);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 2.52, 5.3);
    boiler.castShadow = true;
    group.add(boiler);

    // Silver-graphite front smokebox
    const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(1.54, 1.54, 2.4, 16), graphiteMat);
    smokebox.rotation.x = Math.PI / 2;
    smokebox.position.set(0, 2.52, 9.95);
    smokebox.castShadow = true;
    group.add(smokebox);

    [0.2, 2.1, 4.0, 5.9, 7.8, 8.85].forEach((bz) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.59, 1.59, 0.11, 16), darkIron);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 2.52, bz);
      group.add(band);
    });

    // Smokebox door + brass grab wheel + front platform & air pumps
    const door = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.24, 14), graphiteMat);
    door.rotation.x = Math.PI / 2;
    door.position.set(0, 2.52, 11.2);
    group.add(door);
    const doorCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 8), stripeYellow);
    doorCenter.rotation.x = Math.PI / 2;
    doorCenter.position.set(0, 2.52, 11.34);
    group.add(doorCenter);

    // Iconic Big Boy twin blast smokestacks + sand/steam domes + bell + whistle
    [9.45, 10.35].forEach((sz) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 1.05, 10), bigBoyBlack);
      stack.position.set(0, 4.22, sz);
      stack.castShadow = true;
      group.add(stack);
    });
    // Elongated aerodynamic Big Boy steam/sand casing
    const domeCasing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 4.6), bigBoyBlack);
    domeCasing.position.set(0, 4.06, 5.0);
    group.add(domeCasing);
    const frontSand = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.72, 10), bigBoyBlack);
    frontSand.position.set(0, 4.05, 7.65);
    group.add(frontSand);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.34, 8), brassMat);
    bell.position.set(0, 4.25, 11.0);
    group.add(bell);
    const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.48, 8), brassMat);
    whistle.position.set(0.58, 4.18, 2.2);
    group.add(whistle);

    // Wide American Elevated Cab with glowing firebox & twin cab windows
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.18, 2.75, 3.65), bigBoyBlack);
    cab.position.set(0, 2.38, -1.75);
    cab.castShadow = true;
    group.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.28, 4.25), darkIron);
    cabRoof.position.set(0, 3.85, -1.65);
    cabRoof.castShadow = true;
    group.add(cabRoof);
    const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.16, 3.7), stripeYellow);
    cabStripe.position.set(0, 1.85, -1.75);
    group.add(cabStripe);
    [-2.11, 2.11].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.7), cabGlowMat);
      win.position.set(wx, 2.95, -1.75);
      group.add(win);
    });

    // Classic angled steel pilot / cowcatcher
    const pilotBase = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.28, 1.2), darkIron);
    pilotBase.position.set(0, 0.56, 11.95);
    group.add(pilotBase);
    for (let bx = -1.55; bx <= 1.6; bx += 0.44) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.92, 0.34), bigBoyBlack);
      bar.rotation.x = 0.48;
      bar.position.set(bx, 0.74, 12.15 - Math.abs(bx) * 0.2);
      group.add(bar);
    }

    // Glowing firebox + high-mounted Big Boy headlamp + volumetric beam
    const fireMat = new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xff4500,
      emissiveIntensity: 2.5,
    });
    emissiveParts.push(fireMat);
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.8, 0.45), fireMat);
    firebox.position.set(0, 1.48, 0.28);
    group.add(firebox);
    const fireHalo = makeHeliumHalo(textures, 0xff7b29, 3.4, 0.48);
    fireHalo.position.set(0, 1.5, 0.15);
    group.add(fireHalo);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.4,
    });
    emissiveParts.push(lampMat);
    const lampCase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.68, 0.58), darkIron);
    lampCase.position.set(0, 3.68, 11.2);
    group.add(lampCase);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.16), lampMat);
    lamp.position.set(0, 3.68, 11.5);
    group.add(lamp);

    const lampHalo = makeHeliumHalo(textures, 0xffcf70, 4.0, 0.78);
    lampHalo.position.set(0, 3.68, 11.72);
    lampHalo.userData.baseOpacity = 0.78;
    group.add(lampHalo);
    headlightBeamMats.push(lampHalo.material);

    const beam = makeVolumetricBeam(textures, 0xffc966, 0.3, 4.8, 30, 0.24);
    beam.rotation.x = -Math.PI / 2 - 0.1;
    beam.position.set(0, 3.66, 11.6);
    beam.userData.baseOpacity = 0.24;
    group.add(beam);
    headlightBeamMats.push(beam.material as THREE.Material);

    smokeOrigin = new THREE.Vector3(0, 4.78, 9.9);
  } else if (era === 'diesel') {
    // === ERA 2: HEAVY HOOD-UNIT FREIGHT DIESEL LOCOMOTIVE (EMD SD40 / DASH-9) ===
    const dieselSlate = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0x3b4958,
      metalness: 0.48,
      roughness: 0.58,
    });
    const dieselOchre = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0xd49a2a,
      metalness: 0.32,
      roughness: 0.62,
    });
    const grilleDark = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      metalness: 0.5,
      roughness: 0.78,
    });

    // Dual 3-axle Co-Co freight trucks (6 heavy wheel pairs)
    [-2.4, -1.0, 0.4, 5.4, 6.8, 8.2].forEach((wz) => {
      const wp = makeWheelPair(0.52, false);
      wp.position.set(0, 0.52, wz);
      group.add(wp);
      wheels.push(wp);
    });
    // Heavy truck sideframes + slung belly fuel tank
    [-1.82, 1.82].forEach((sx) => {
      [-1.0, 6.8].forEach((tz) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 4.1), darkIron);
        frame.position.set(sx, 0.66, tz);
        group.add(frame);
      });
    });
    const bellyTank = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.78, 3.85), darkIron);
    bellyTank.position.set(0, 0.56, 2.9);
    bellyTank.castShadow = true;
    group.add(bellyTank);

    // Side walkways + safety handrails along the whole hood unit
    [-2.02, 2.02].forEach((sx) => {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 13.4), dieselOchre);
      walk.position.set(sx, 1.04, 3.0);
      group.add(walk);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 9.6), dieselOchre);
      rail.position.set(sx + (sx > 0 ? 0.16 : -0.16), 1.98, 1.6);
      group.add(rail);
      for (let pz = -2.8; pz <= 6.2; pz += 1.5) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.06), dieselOchre);
        post.position.set(sx + (sx > 0 ? 0.16 : -0.16), 1.52, pz);
        group.add(post);
      }
    });

    // Short Low Hood Nose (with hazard yellow nose stripe!)
    const shortHood = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.82, 2.35), dieselOchre);
    shortHood.position.set(0, 1.92, 8.2);
    shortHood.castShadow = true;
    group.add(shortHood);
    const nosePlate = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.55, 0.18), grilleDark);
    nosePlate.position.set(0, 1.48, 9.38);
    group.add(nosePlate);

    // Angular Full-Width Freight Cab + twin windshields + roof AC & air-horns
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.85, 2.68, 3.0), dieselSlate);
    cab.position.set(0, 2.36, 5.7);
    cab.castShadow = true;
    group.add(cab);
    const cabBand = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.44, 3.04), dieselOchre);
    cabBand.position.set(0, 1.62, 5.7);
    group.add(cabBand);
    // Front split windshields
    [-0.95, 0.95].forEach((wx) => {
      const ws = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.72, 0.12), cabGlowMat);
      ws.rotation.x = -0.14;
      ws.position.set(wx, 3.16, 7.22);
      group.add(ws);
    });
    // Side cab windows
    [-1.95, 1.95].forEach((wx) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 1.55), cabGlowMat);
      sw.position.set(wx, 3.02, 5.75);
      group.add(sw);
    });
    // Air horn cluster & amber roof strobe
    const hornBox = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.25, 0.55), brassMat);
    hornBox.position.set(0, 3.82, 5.9);
    group.add(hornBox);

    // Long Hood Engine Compartment + yellow frame stripe + raised radiator flare
    const longHood = new THREE.Mesh(new THREE.BoxGeometry(2.85, 2.52, 7.9), dieselSlate);
    longHood.position.set(0, 2.28, 0.45);
    longHood.castShadow = true;
    group.add(longHood);
    const longStripe = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.42, 7.92), dieselOchre);
    longStripe.position.set(0, 1.56, 0.45);
    group.add(longStripe);
    // Flared radiator wings at rear
    const radFlare = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.85, 3.6), grilleDark);
    radFlare.position.set(0, 3.05, -1.55);
    radFlare.castShadow = true;
    group.add(radFlare);
    // Slatted side intake grilles
    [-1.46, 1.46].forEach((sx) => {
      for (let gz = -2.8; gz <= 3.0; gz += 1.4) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.92), grilleDark);
        vent.position.set(sx, 2.65, gz);
        group.add(vent);
      }
    });
    // 3 Rooftop radiator fan shrouds
    [-2.5, -1.1, 0.3].forEach((fz) => {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.22, 12), darkIron);
      fan.position.set(0, 3.62, fz);
      group.add(fan);
    });
    // Heavy Diesel Exhaust Stack with soot collar
    const exStack = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.78, 1.25), grilleDark);
    exStack.position.set(0, 3.85, 2.35);
    group.add(exStack);

    // Classic sloped freight snowplow pilot
    const plow = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.86, 0.45), darkIron);
    plow.rotation.x = 0.28;
    plow.position.set(0, 0.62, 9.95);
    group.add(plow);

    // Twin ditch lights + cab top headlight
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 3.6,
    });
    emissiveParts.push(lampMat);
    const topLamp = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 0.16), lampMat);
    topLamp.position.set(0, 3.45, 7.25);
    group.add(topLamp);
    [-1.15, 1.15].forEach((lx) => {
      const ditch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.16), lampMat);
      ditch.position.set(lx, 1.32, 9.42);
      group.add(ditch);

      const halo = makeHeliumHalo(textures, 0xfef08a, 3.0, 0.72);
      halo.position.set(lx, 1.35, 9.6);
      halo.userData.baseOpacity = 0.72;
      group.add(halo);
      headlightBeamMats.push(halo.material);

      const beam = makeVolumetricBeam(textures, 0xfde68a, 0.26, 4.1, 29, 0.22);
      beam.rotation.x = -Math.PI / 2 - 0.08;
      beam.position.set(lx, 1.4, 9.55);
      beam.userData.baseOpacity = 0.22;
      group.add(beam);
      headlightBeamMats.push(beam.material as THREE.Material);
    });

    smokeOrigin = new THREE.Vector3(0, 4.28, 2.35);
  } else {
    // === ERA 3: BREITSPURBAHN — BROAD-GAUGE APOCALYPSE SUPER-LOCOMOTIVE ===
    const ironArmor = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0x353736,
      metalness: 0.72,
      roughness: 0.56,
    });
    const rustSteel = new THREE.MeshStandardMaterial({
      map: textures.crimsonArmor,
      color: 0x5c3024,
      metalness: 0.54,
      roughness: 0.68,
    });
    const furnaceGlow = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xd97706,
      emissiveIntensity: 2.3,
      roughness: 0.3,
    });
    emissiveParts.push(furnaceGlow);

    // Massive broad-gauge armored wheels (8 pairs) tucked inside heavy skirts
    [-2.7, -1.0, 0.8, 2.6, 4.4, 6.2, 8.0, 9.8].forEach((wz) => {
      const wp = makeWheelPair(0.68, false, 4.35);
      wp.position.set(0, 0.68, wz);
      group.add(wp);
      wheels.push(wp);
    });

    // Colossal broad-gauge armored side skirts protecting the bogies
    [-2.75, 2.75].forEach((sx) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.95, 14.8), ironArmor);
      skirt.position.set(sx, 1.38, 4.0);
      skirt.castShadow = true;
      group.add(skirt);
      // Heavy riveted steel buttress ribs along sides
      for (let rz = -2.6; rz <= 10.2; rz += 2.15) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.58, 3.0, 0.42), rustSteel);
        rib.position.set(sx, 2.32, rz);
        group.add(rib);
      }
      // Side armored vision ports / furnace vents
      for (let vz = -1.5; vz <= 8.5; vz += 2.5) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 1.15), furnaceGlow);
        vent.position.set(sx + (sx > 0 ? 0.22 : -0.22), 2.75, vz);
        group.add(vent);
      }
    });

    // Monumental Broad-Gauge Armored Main Body (5.4m wide fortress!)
    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.05, 13.8), ironArmor);
    mainHull.position.set(0, 2.62, 3.5);
    mainHull.castShadow = true;
    mainHull.receiveShadow = true;
    group.add(mainHull);

    // Sloped Fortress Armor Prow + Twin Ramming Blades
    const prow = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.65, 2.6), rustSteel);
    prow.rotation.x = 0.38;
    prow.position.set(0, 1.98, 10.9);
    prow.castShadow = true;
    group.add(prow);
    const plowBladeL = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.4, 0.46), ironArmor);
    plowBladeL.rotation.y = 0.42;
    plowBladeL.rotation.x = 0.28;
    plowBladeL.position.set(-1.32, 0.92, 12.15);
    const plowBladeR = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.4, 0.46), ironArmor);
    plowBladeR.rotation.y = -0.42;
    plowBladeR.rotation.x = 0.28;
    plowBladeR.position.set(1.32, 0.92, 12.15);
    group.add(plowBladeL, plowBladeR);

    // Heavy Elevated Armored Command Bridge / Narrow Visor Slit Cab
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.85, 1.65, 4.2), ironArmor);
    bridge.position.set(0, 4.42, 7.6);
    bridge.castShadow = true;
    group.add(bridge);
    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.26, 0.18), furnaceGlow);
    visorSlit.position.set(0, 4.55, 9.72);
    group.add(visorSlit);
    [-2.44, 2.44].forEach((sx) => {
      const sideSlit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 1.8), furnaceGlow);
      sideSlit.position.set(sx, 4.55, 7.6);
      group.add(sideSlit);
    });

    // Twin gigantic armored exhaust stacks (diesel-turbine/coal furnace dreadnought!)
    [-1.4, 1.4].forEach((sx) => {
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 1.65, 10), darkIron);
      chimney.position.set(sx, 4.78, 1.6);
      chimney.castShadow = true;
      group.add(chimney);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.24, 10), rustSteel);
      collar.position.set(sx, 5.48, 1.6);
      group.add(collar);
    });

    // Reinforced Rooftop Girder Spine + Flak/Command Cupola
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.34, 8.2), rustSteel);
    roofPlate.position.set(0, 4.22, -0.2);
    group.add(roofPlate);
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.32, 0.92, 8), ironArmor);
    cupola.position.set(0, 4.82, -1.6);
    cupola.castShadow = true;
    group.add(cupola);
    [-0.25, 0.25].forEach((bx) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), darkIron);
      barrel.rotation.x = Math.PI / 2 - 0.18;
      barrel.position.set(bx, 4.92, -0.45);
      group.add(barrel);
    });

    // Heavy twin halogen bunker searchlights (warm amber-white, NOT sci-fi cyan)
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.6,
    });
    emissiveParts.push(lampMat);
    [-1.6, 1.6].forEach((lx) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 0.45), darkIron);
      housing.position.set(lx, 3.65, 10.45);
      group.add(housing);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.12), lampMat);
      lens.position.set(lx, 3.65, 10.7);
      group.add(lens);

      const halo = makeHeliumHalo(textures, 0xffb347, 4.2, 0.8);
      halo.position.set(lx, 3.65, 10.95);
      halo.userData.baseOpacity = 0.8;
      group.add(halo);
      headlightBeamMats.push(halo.material);

      const beam = makeVolumetricBeam(textures, 0xffc266, 0.38, 5.4, 34, 0.26);
      beam.rotation.x = -Math.PI / 2 - 0.08;
      beam.position.set(lx, 3.62, 10.9);
      beam.userData.baseOpacity = 0.26;
      group.add(beam);
      headlightBeamMats.push(beam.material as THREE.Material);
    });

    smokeOrigin = new THREE.Vector3(0, 5.58, 1.6);
  }
  if (hasCowcatcher) {
    const ramGroup = new THREE.Group();
    const ramMat = new THREE.MeshStandardMaterial({
      map: textures.crimsonArmor,
      color: 0x991b1b,
      metalness: 0.78,
      roughness: 0.38,
    });
    const noseZ = frontBeamZ + 0.55;
    const widthScale = era === 'electric' ? 1.28 : 1.0;
    const wedgeL = new THREE.Mesh(new THREE.BoxGeometry(2.1 * widthScale, 1.28, 0.34), ramMat);
    wedgeL.position.set(-0.92 * widthScale, 0.85, noseZ);
    wedgeL.rotation.y = 0.42;
    wedgeL.rotation.x = 0.22;
    const wedgeR = new THREE.Mesh(new THREE.BoxGeometry(2.1 * widthScale, 1.28, 0.34), ramMat);
    wedgeR.position.set(0.92 * widthScale, 0.85, noseZ);
    wedgeR.rotation.y = -0.42;
    wedgeR.rotation.x = 0.22;
    ramGroup.add(wedgeL, wedgeR);

    for (let sx = -1.35 * widthScale; sx <= 1.4 * widthScale; sx += 0.68) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78, 4), darkIron);
      spike.rotation.x = Math.PI / 2;
      spike.position.set(sx, 0.62, noseZ + 0.45 - Math.abs(sx) * 0.32);
      ramGroup.add(spike);
    }
    group.add(ramGroup);
  }

  return { group, wheels, rods, smokeOrigin, emissiveParts, headlightBeamMats };
}

export function buildTrainCar(
  carIndex: number,
  textures: ProceduralTextureSet,
  carType: CarType = carIndex === 0 ? 'enclosed' : 'flatcar',
): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const isMetroBlueCar = carIndex % 2 === 0;

  const steelMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x3b424a,
    metalness: 0.7,
    roughness: 0.5,
  });
  const blueMat = new THREE.MeshStandardMaterial({
    map: textures.metroBlue,
    metalness: 0.45,
    roughness: 0.6,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    map: textures.crimsonArmor,
    metalness: 0.48,
    roughness: 0.55,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    color: 0x9a7550,
    roughness: 0.88,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.85,
    roughness: 0.3,
  });

  // Underframe chassis + structural cross-beams
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH - 0.16, 0.38, CAR_LENGTH),
    steelMat,
  );
  chassis.position.y = 0.68;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Wooden plank deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH, 0.12, CAR_LENGTH - 0.1),
    deckMat,
  );
  deck.position.y = CAR_DECK_Y - 0.04;
  deck.receiveShadow = true;
  group.add(deck);

  const sideArmorMat = isMetroBlueCar ? blueMat : crimsonMat;

  if (carType === 'enclosed') {
    // === ENCLOSED ARMORED BOXCAR (Cutaway Isometric Roof for Interior Visibility) ===
    const wallMat = blueMat;
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
    });

    // Armored side wall panels flanking open center boarding doorway
    [-CAR_WIDTH / 2 + 0.12, CAR_WIDTH / 2 - 0.12].forEach((sx) => {
      [-3.75, 3.75].forEach((wz) => {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.05, 4.1), wallMat);
        panel.position.set(sx, CAR_DECK_Y + 1.02, wz);
        panel.castShadow = true;
        group.add(panel);

        // Window slit with glowing interior
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 1.15), winMat);
        win.position.set(sx, CAR_DECK_Y + 1.45, wz);
        group.add(win);
      });

      // Side eaves / cutaway roof overhang strips
      const eave = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, CAR_LENGTH - 0.15), steelMat);
      eave.position.set(sx + (sx > 0 ? -0.35 : 0.35), CAR_DECK_Y + 2.12, 0);
      eave.castShadow = true;
      group.add(eave);
    });

    // Structural overhead roof arches (keeps center visible while framing enclosed roof!)
    [-5.6, -1.9, 1.9, 5.6].forEach((az) => {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH - 0.1, 0.18, 0.38), steelMat);
      arch.position.set(0, CAR_DECK_Y + 2.15, az);
      arch.castShadow = true;
      group.add(arch);
    });

    // End bulkheads with arched walkway door
    [-CAR_LENGTH / 2 + 0.16, CAR_LENGTH / 2 - 0.16].forEach((bz) => {
      [-1.58, 1.58].forEach((bx) => {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.05, 0.22), wallMat);
        jamb.position.set(bx, CAR_DECK_Y + 1.02, bz);
        group.add(jamb);
      });
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.45, 0.24), steelMat);
      lintel.position.set(0, CAR_DECK_Y + 1.82, bz);
      group.add(lintel);
    });
  } else if (carType === 'tank') {
    // === TANKER & BATTERY CAR ===
    const tankMat = new THREE.MeshStandardMaterial({
      map: textures.crimsonArmor,
      color: 0x92400e,
      metalness: 0.65,
      roughness: 0.45,
    });
    [-1.88, 1.88].forEach((tx) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 10.2, 12), tankMat);
      cyl.rotation.x = Math.PI / 2;
      cyl.position.set(tx, CAR_DECK_Y + 0.64, 0);
      cyl.castShadow = true;
      group.add(cyl);

      [-3.2, 0, 3.2].forEach((bz) => {
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.61, 0.61, 0.16, 12), steelMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(tx, CAR_DECK_Y + 0.64, bz);
        group.add(strap);
      });

      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.35, 8), brassMat);
      valve.position.set(tx, CAR_DECK_Y + 1.28, 0);
      group.add(valve);
    });
  } else if (carType === 'greenhouse') {
    // === GREENHOUSE CAR (Glass Frames + UV Grow Lamps) ===
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      transparent: true,
      opacity: 0.36,
      roughness: 0.15,
      metalness: 0.1,
    });
    const uvMat = new THREE.MeshStandardMaterial({
      color: 0xd946ef,
      emissive: 0xa855f7,
      emissiveIntensity: 1.8,
    });

    [-CAR_WIDTH / 2 + 0.1, CAR_WIDTH / 2 - 0.1].forEach((sx) => {
      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, CAR_LENGTH - 0.4), glassMat);
      glassWall.position.set(sx, CAR_DECK_Y + 0.9, 0);
      group.add(glassWall);

      for (let rz = -4.8; rz <= 4.8; rz += 2.4) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.12), steelMat);
        frame.position.set(sx, CAR_DECK_Y + 0.92, rz);
        group.add(frame);
      }
    });

    [-3.6, 0, 3.6].forEach((az) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH - 0.15, 0.12, 0.14), steelMat);
      beam.position.set(0, CAR_DECK_Y + 1.9, az);
      group.add(beam);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.18), uvMat);
      lamp.position.set(0, CAR_DECK_Y + 1.8, az);
      group.add(lamp);
    });
  } else if (carType === 'howitzer') {
    // === 150mm ARTILLERY GUN CARRIAGE CAR ===
    const gunMetalMat = new THREE.MeshStandardMaterial({
      color: 0x3f4742,
      metalness: 0.78,
      roughness: 0.34,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x262a2e,
      metalness: 0.86,
      roughness: 0.25,
    });
    const shieldMat = new THREE.MeshStandardMaterial({
      map: textures.crimsonArmor,
      color: 0x6e2a23,
      metalness: 0.58,
      roughness: 0.45,
    });

    // Reinforced armored half-skirts along carriage flanks
    [-CAR_WIDTH / 2 + 0.09, CAR_WIDTH / 2 - 0.09].forEach((sx) => {
      const armor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, CAR_LENGTH - 0.4), shieldMat);
      armor.position.set(sx, CAR_DECK_Y + 0.28, 0);
      armor.castShadow = true;
      group.add(armor);
    });

    // Outrigger stabilizer spades (deploy down when stopped/slow!)
    (
      [
        ['spadeLeft', -CAR_WIDTH / 2 - 0.24],
        ['spadeRight', CAR_WIDTH / 2 + 0.24],
      ] as [string, number][]
    ).forEach(([spadeName, sx]) => {
      const spade = new THREE.Group();
      spade.name = spadeName;
      spade.position.set(sx, 0.88, 0.2);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.55), steelMat);
      arm.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.85), gunMetalMat);
      foot.position.set(sx < 0 ? -0.1 : 0.1, -0.58, 0);
      foot.castShadow = true;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.62, 6), brassMat);
      strut.position.set(sx < 0 ? -0.08 : 0.08, -0.28, 0);
      spade.add(arm, foot, strut);
      group.add(spade);
    });

    // Slewing ring & armored traversing base
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.34, 16), gunMetalMat);
    ring.position.set(0, CAR_DECK_Y + 0.17, 0.2);
    ring.castShadow = true;
    ring.receiveShadow = true;
    group.add(ring);

    const hazardRing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 0.08, 16),
      new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.5 }),
    );
    hazardRing.position.set(0, CAR_DECK_Y + 0.32, 0.2);
    group.add(hazardRing);

    // Ready-rack of 150mm brass-cased shells on rear corner
    for (let r = 0; r < 4; r++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.68, 8), brassMat);
      shell.position.set(-1.35 + r * 0.26, CAR_DECK_Y + 0.38, -4.4);
      shell.castShadow = true;
      group.add(shell);
      const warhead = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.4, roughness: 0.4 }),
      );
      warhead.position.set(-1.35 + r * 0.26, CAR_DECK_Y + 0.84, -4.4);
      group.add(warhead);
    }

    // Traversing Howitzer Turret Group (rotates 360 deg yaw)
    const turret = new THREE.Group();
    turret.name = 'howitzerTurret';
    turret.position.set(0, CAR_DECK_Y + 0.36, 0.2);

    const turntable = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.3, 0.26, 12), gunMetalMat);
    turntable.position.y = 0.12;
    turntable.castShadow = true;
    turret.add(turntable);

    // Sloped gun shield + left/right trunnion cheeks
    const shieldCenter = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.35, 0.22), shieldMat);
    shieldCenter.position.set(0, 0.92, 0.68);
    shieldCenter.rotation.x = -0.24;
    shieldCenter.castShadow = true;
    turret.add(shieldCenter);

    [-0.58, 0.58].forEach((cx) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 1.55), gunMetalMat);
      cheek.position.set(cx, 0.68, 0);
      cheek.castShadow = true;
      turret.add(cheek);
    });

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 10), brassMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0.76, 0.72, -0.32);
    turret.add(wheel);

    // Elevating Cradle + 150mm Recoiling Tube Group
    const barrelGroup = new THREE.Group();
    barrelGroup.name = 'howitzerBarrel';
    barrelGroup.position.set(0, 0.98, 0.08);
    barrelGroup.rotation.x = -THREE.MathUtils.degToRad(34);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 1.65), gunMetalMat);
    cradle.position.set(0, 0, 0.1);
    cradle.castShadow = true;
    barrelGroup.add(cradle);

    const tube = new THREE.Group();
    tube.name = 'howitzerTube';

    // Breech block
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.95), brassMat);
    breech.position.set(0, 0.02, -0.68);
    breech.castShadow = true;
    tube.add(breech);

    // Hydraulic recoil recuperator cylinder above barrel
    const recuperator = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.75, 8), steelMat);
    recuperator.rotation.x = Math.PI / 2;
    recuperator.position.set(0, 0.28, 0.85);
    tube.add(recuperator);

    // Heavy 150mm main cannon barrel (extends along +Z)
    const mainBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 4.45, 12), barrelMat);
    mainBarrel.rotation.x = Math.PI / 2;
    mainBarrel.position.set(0, 0.02, 2.05);
    mainBarrel.castShadow = true;
    tube.add(mainBarrel);

    // Muzzle brake baffle at tip
    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.56), gunMetalMat);
    muzzleBrake.position.set(0, 0.02, 4.35);
    muzzleBrake.castShadow = true;
    tube.add(muzzleBrake);

    barrelGroup.add(tube);
    turret.add(barrelGroup);
    group.add(turret);
  } else if (carType === 'battle_50mm') {
    // === WW1 ARMORED BATTLE CAR (50mm Rapid-Fire Cannon Turret) ===
    const ww1ArmorMat = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0x525b4e,
      metalness: 0.68,
      roughness: 0.48,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f2e,
      metalness: 0.85,
      roughness: 0.28,
    });
    const slitMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    // Full riveted armored lower casemate skirts
    [-CAR_WIDTH / 2 + 0.14, CAR_WIDTH / 2 - 0.14].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.38, CAR_LENGTH - 0.45), ww1ArmorMat);
      side.position.set(sx, CAR_DECK_Y + 0.66, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      group.add(side);

      // Sloped upper eaves & riveted vertical ribs
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, CAR_LENGTH - 0.4), steelMat);
      cap.position.set(sx + (sx > 0 ? -0.1 : 0.1), CAR_DECK_Y + 1.38, 0);
      group.add(cap);

      for (let rz = -4.6; rz <= 4.6; rz += 2.3) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.42, 0.16), steelMat);
        rib.position.set(sx, CAR_DECK_Y + 0.66, rz);
        group.add(rib);
        if (Math.abs(rz) > 1.0) {
          const slit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.72), slitMat);
          slit.position.set(sx, CAR_DECK_Y + 1.04, rz > 0 ? rz - 1.15 : rz + 1.15);
          group.add(slit);
        }
      }
    });

    // Armored end bulkheads with narrow firing slits & doorway
    [-CAR_LENGTH / 2 + 0.22, CAR_LENGTH / 2 - 0.22].forEach((bz) => {
      [-1.55, 1.55].forEach((bx) => {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.38, 0.24), ww1ArmorMat);
        jamb.position.set(bx, CAR_DECK_Y + 0.66, bz);
        jamb.castShadow = true;
        group.add(jamb);
      });
    });

    // Elevated armored barbette roof deck
    const barbette = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH - 0.72, 0.34, 4.6), steelMat);
    barbette.position.set(0, CAR_DECK_Y + 1.42, 0);
    barbette.castShadow = true;
    barbette.receiveShadow = true;
    group.add(barbette);

    // Classic WW1 brass-ringed slewing ring
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.22, 10), brassMat);
    ring.position.set(0, CAR_DECK_Y + 1.66, 0);
    group.add(ring);

    // Rotating WW1 Octagonal 50mm Turret
    const turret = new THREE.Group();
    turret.name = 'battleTurret';
    turret.position.set(0, CAR_DECK_Y + 1.76, 0);

    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.24, 0.92, 8), ww1ArmorMat);
    cupola.position.y = 0.46;
    cupola.castShadow = true;
    turret.add(cupola);

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.06, 0.16, 8), steelMat);
    roof.position.y = 0.98;
    turret.add(roof);

    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 8), brassMat);
    hatch.position.set(0, 1.08, -0.18);
    turret.add(hatch);

    // Gun mantlet plate
    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.54, 0.28), gunMat);
    mantlet.position.set(0, 0.52, 1.08);
    turret.add(mantlet);

    // Recoiling 50mm Cannon Tube
    const tube = new THREE.Group();
    tube.name = 'battleTube';
    tube.position.set(0, 0.52, 0);

    const barrel50 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 2.95, 10), gunMat);
    barrel50.rotation.x = Math.PI / 2;
    barrel50.position.set(0, 0, 2.18);
    barrel50.castShadow = true;
    tube.add(barrel50);

    const recup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.05, 8), brassMat);
    recup.rotation.x = Math.PI / 2;
    recup.position.set(0, 0.16, 1.32);
    tube.add(recup);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.22, 8), steelMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0, 3.68);
    tube.add(muzzle);

    turret.add(tube);
    group.add(turret);

    // Stacked deck sandbags & brass ammo crates flanking the WW1 casemate
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x8b7e62, roughness: 0.96 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x4f5a3f, roughness: 0.82 });
    [-1.45, 1.45].forEach((sx) => {
      for (const bz of [-3.6, -2.9]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 0.58), bagMat);
        bag.position.set(sx, CAR_DECK_Y + 0.17, bz);
        bag.castShadow = true;
        group.add(bag);
      }
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.82), crateMat);
      crate.position.set(sx, CAR_DECK_Y + 0.19, 3.35);
      crate.castShadow = true;
      group.add(crate);
    });
  } else if (carType === 'battle_75mm') {
    // === WW2 HEAVY ARMORED BATTLE CAR (75mm Sloped Steel Turret) ===
    const panzerMat = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0x3b4047,
      metalness: 0.72,
      roughness: 0.42,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x1e2226,
      metalness: 0.88,
      roughness: 0.24,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.3,
      roughness: 0.55,
    });

    // Heavy sloped WW2 side armor skirts
    [-CAR_WIDTH / 2 + 0.12, CAR_WIDTH / 2 - 0.12].forEach((sx) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.24, CAR_LENGTH - 0.35), panzerMat);
      skirt.position.set(sx, CAR_DECK_Y + 0.54, 0);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      group.add(skirt);

      const slopedUpper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, CAR_LENGTH - 0.45), panzerMat);
      slopedUpper.position.set(sx + (sx > 0 ? -0.18 : 0.18), CAR_DECK_Y + 1.24, 0);
      slopedUpper.rotation.z = sx > 0 ? 0.44 : -0.44;
      slopedUpper.castShadow = true;
      group.add(slopedUpper);

      // Painted recognition band
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 2.2), stripeMat);
      stripe.position.set(sx, CAR_DECK_Y + 0.78, 0);
      group.add(stripe);
    });

    // Sloped glacis deck bulkheads & ammo bustle boxes
    [-CAR_LENGTH / 2 + 0.24, CAR_LENGTH / 2 - 0.24].forEach((bz) => {
      [-1.52, 1.52].forEach((bx) => {
        const block = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.38, 0.34), panzerMat);
        block.position.set(bx, CAR_DECK_Y + 0.68, bz);
        block.castShadow = true;
        group.add(block);
      });
    });

    // Raised armored fighting compartment roof
    const hullTop = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH - 0.6, 0.42, 6.2), panzerMat);
    hullTop.position.set(0, CAR_DECK_Y + 1.4, 0);
    hullTop.castShadow = true;
    hullTop.receiveShadow = true;
    group.add(hullTop);

    // Extra spare tread/ammo crates strapped to rear deck
    for (let k = -1; k <= 1; k++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.38, 0.68), steelMat);
      box.position.set(k * 0.96, CAR_DECK_Y + 1.62, -2.6);
      box.castShadow = true;
      group.add(box);
    }

    // Rotating WW2 Heavy Low-Profile 75mm Turret
    const turret = new THREE.Group();
    turret.name = 'battleTurret';
    turret.position.set(0, CAR_DECK_Y + 1.62, 0.35);

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.96, 2.75), panzerMat);
    body.position.set(0, 0.48, -0.05);
    body.castShadow = true;
    turret.add(body);

    // Sloped turret cheeks / front plate
    const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.88, 0.56), steelMat);
    frontSlope.position.set(0, 0.48, 1.36);
    frontSlope.rotation.x = -0.35;
    frontSlope.castShadow = true;
    turret.add(frontSlope);

    // Rear turret stowage bustle
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 0.92), steelMat);
    bustle.position.set(0, 0.56, -1.72);
    bustle.castShadow = true;
    turret.add(bustle);

    // Commander cupola + hatch + antenna whip
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.34, 10), panzerMat);
    cupola.position.set(-0.55, 1.1, -0.38);
    cupola.castShadow = true;
    turret.add(cupola);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.85, 4), barrelMat);
    ant.position.set(0.82, 1.78, -1.2);
    turret.add(ant);

    // Rounded cast-steel mantlet
    const mantlet = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.48, 10), barrelMat);
    mantlet.rotation.z = Math.PI / 2;
    mantlet.position.set(0, 0.52, 1.56);
    mantlet.castShadow = true;
    turret.add(mantlet);

    // Recoiling Long 75mm High-Velocity Cannon + Muzzle Brake + Coaxial MG
    const tube = new THREE.Group();
    tube.name = 'battleTube';
    tube.position.set(0, 0.52, 0);

    const barrel75 = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.165, 4.35, 12), barrelMat);
    barrel75.rotation.x = Math.PI / 2;
    barrel75.position.set(0, 0, 3.35);
    barrel75.castShadow = true;
    tube.add(barrel75);

    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.52), panzerMat);
    muzzleBrake.position.set(0, 0, 5.56);
    muzzleBrake.castShadow = true;
    tube.add(muzzleBrake);

    const coax = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.25, 6), barrelMat);
    coax.rotation.x = Math.PI / 2;
    coax.position.set(0.42, 0.02, 2.02);
    tube.add(coax);

    turret.add(tube);
    group.add(turret);
  } else if (carType === 'garage_civilian' || carType === 'garage_military') {
    // === VEHICLE CARRIER CAR (Civilian Auto Rack OR Military Armor Carrier) ===
    const isMil = carType === 'garage_military';
    const railMat = new THREE.MeshStandardMaterial({
      color: isMil ? 0x3f4a36 : 0x3b424c,
      roughness: 0.72,
      metalness: 0.55,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      roughness: 0.65,
      metalness: 0.25,
    });
    const deckStripMat = new THREE.MeshStandardMaterial({
      color: isMil ? 0x4b5320 : 0x52525b,
      roughness: 0.85,
      metalness: 0.45,
    });

    // Twin wheel-track tread plates on deck
    [-0.95, 0.95].forEach((tx) => {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, CAR_LENGTH - 1.2), deckStripMat);
      tread.position.set(tx, CAR_DECK_Y + 0.03, 0);
      tread.receiveShadow = true;
      group.add(tread);
    });

    // Right side (+X) fixed guardrail & bumper posts
    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, isMil ? 0.78 : 0.62, CAR_LENGTH - 0.6),
      railMat,
    );
    rightWall.position.set(CAR_WIDTH / 2 - 0.09, CAR_DECK_Y + (isMil ? 0.39 : 0.31), 0);
    rightWall.castShadow = true;
    group.add(rightWall);

    // Hazard stripe band along right side and end caps
    const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, CAR_LENGTH - 0.8), hazardMat);
    stripeR.position.set(CAR_WIDTH / 2 + 0.01, CAR_DECK_Y + 0.22, 0);
    group.add(stripeR);

    // Left side (-X) split guardrails leaving a wide 4.8m loading bay in the center
    [-3.9, 3.9].forEach((sz) => {
      const sideSeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, isMil ? 0.72 : 0.56, 3.1), railMat);
      sideSeg.position.set(-CAR_WIDTH / 2 + 0.09, CAR_DECK_Y + (isMil ? 0.36 : 0.28), sz);
      sideSeg.castShadow = true;
      group.add(sideSeg);
      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 2.9), hazardMat);
      stripeL.position.set(-CAR_WIDTH / 2 - 0.01, CAR_DECK_Y + 0.22, sz);
      group.add(stripeL);
    });

    // Wheel chocks & overhead amber marker frame
    [-2.5, 2.5].forEach((cz) => {
      [-1.0, 1.0].forEach((cx) => {
        const chock = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.24), hazardMat);
        chock.position.set(cx, CAR_DECK_Y + 0.07, cz);
        group.add(chock);
      });
    });

    if (isMil) {
      // Heavy olive ammo crates at ends
      [-4.6, 4.6].forEach((az) => {
        const locker = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 0.95), railMat);
        locker.position.set(0.3, CAR_DECK_Y + 0.32, az);
        locker.castShadow = true;
        group.add(locker);
      });
      // Overhead steel gantry arch (high enough to clear the tank)
      [-4.0, 4.0].forEach((gz) => {
        [-CAR_WIDTH / 2 + 0.12, CAR_WIDTH / 2 - 0.12].forEach((gx) => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), steelMat);
          p.position.set(gx, CAR_DECK_Y + 0.7, gz);
          group.add(p);
        });
      });
    } else {
      // Civilian car-carrier yellow tubular rack posts & beacon bar
      [-3.8, 3.8].forEach((gz) => {
        [-CAR_WIDTH / 2 + 0.12, CAR_WIDTH / 2 - 0.12].forEach((gx) => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.14), brassMat);
          p.position.set(gx, CAR_DECK_Y + 0.92, gz);
          group.add(p);
        });
      });
      const lampBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.14, 2.2),
        new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      );
      lampBar.position.set(CAR_WIDTH / 2 - 0.14, CAR_DECK_Y + 1.82, 0);
      group.add(lampBar);
    }

    // === ANIMATED TWO-PANEL FOLDING STEEL LOADING RAMP (-X SIDE) ===
    const rampWidth = isMil ? 4.1 : 3.4;
    const rampPivot = new THREE.Group();
    rampPivot.position.set(-CAR_WIDTH / 2, CAR_DECK_Y, 0);
    // Panel 1 (inner hinged ramp, extends -1.9m along -X when flat)
    const p1Len = 1.9;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(p1Len, 0.12, rampWidth), railMat);
    p1.position.set(-p1Len / 2, -0.04, 0);
    p1.castShadow = true;
    p1.receiveShadow = true;
    rampPivot.add(p1);
    [-rampWidth / 2 + 0.12, rampWidth / 2 - 0.12].forEach((ez) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(p1Len, 0.12, 0.16), hazardMat);
      curb.position.set(-p1Len / 2, 0.06, ez);
      rampPivot.add(curb);
    });

    // Panel 2 (outer tip hinged to end of panel 1, unfolds to reach y=0 cleanly)
    const tipPivot = new THREE.Group();
    tipPivot.position.set(-p1Len, 0, 0);
    const p2Len = 1.9;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(p2Len, 0.1, rampWidth - 0.08), railMat);
    p2.position.set(-p2Len / 2, -0.03, 0);
    p2.castShadow = true;
    p2.receiveShadow = true;
    tipPivot.add(p2);
    [-rampWidth / 2 + 0.16, rampWidth / 2 - 0.16].forEach((ez) => {
      const curb2 = new THREE.Mesh(new THREE.BoxGeometry(p2Len, 0.1, 0.14), hazardMat);
      curb2.position.set(-p2Len / 2, 0.05, ez);
      tipPivot.add(curb2);
    });
    // Glowing guide strip when ramp is deployed
    const rampGuideMat = new THREE.MeshBasicMaterial({
      color: isMil ? 0x84cc16 : 0xfbbf24,
      transparent: true,
      opacity: 0,
    });
    const guideStrip = new THREE.Mesh(new THREE.BoxGeometry(p1Len + p2Len - 0.3, 0.03, 0.38), rampGuideMat);
    guideStrip.position.set(-(p1Len + p2Len) / 2, 0.04, 0);
    rampPivot.add(guideStrip);

    rampPivot.add(tipPivot);
    // Start stowed vertically folded
    rampPivot.rotation.z = -1.52;
    tipPivot.rotation.z = Math.PI - 0.12;
    group.add(rampPivot);

    group.userData.rampPivot = rampPivot;
    group.userData.rampTipPivot = tipPivot;
    group.userData.rampGuideMat = rampGuideMat;
    group.userData.rampDeployed = 0; // 0=stowed, 1=lowered
    group.userData.carrierKind = isMil ? 'military' : 'civilian';
  } else if (carType === 'railway_crane') {
    // === HEAVY RAILWAY RECOVERY CRANE CAR ===
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.56,
      metalness: 0.45,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.65,
      metalness: 0.72,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      roughness: 0.65,
      metalness: 0.25,
    });

    // Heavy reinforced outrigger frame bed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(CAR_WIDTH - 0.1, 0.38, CAR_LENGTH - 0.6), darkMat);
    bed.position.set(0, CAR_DECK_Y + 0.19, 0);
    bed.castShadow = true;
    bed.receiveShadow = true;
    group.add(bed);

    // 4 deployable hydraulic outrigger beams (animated outward/down when recovering)
    const outriggers: THREE.Group[] = [];
    [
      [-1, -3.5],
      [1, -3.5],
      [-1, 3.5],
      [1, 3.5],
    ].forEach(([sx, oz]) => {
      const rig = new THREE.Group();
      rig.position.set(sx * 2.1, CAR_DECK_Y + 0.18, oz);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.32), hazardMat);
      beam.position.set(sx * 0.45, 0, 0);
      rig.add(beam);
      const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.95, 8), darkMat);
      jack.position.set(sx * 1.1, -0.45, 0);
      rig.add(jack);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.65), yellowMat);
      foot.position.set(sx * 1.1, -0.92, 0);
      rig.add(foot);
      rig.position.x = sx * 1.25;
      rig.position.y = CAR_DECK_Y + 0.24;
      group.add(rig);
      outriggers.push(rig);
    });

    // Rotating crane turret cab & counterweight
    const craneTurret = new THREE.Group();
    craneTurret.position.set(0, CAR_DECK_Y + 0.38, 0);

    const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.26, 12), darkMat);
    slewRing.position.y = 0.13;
    craneTurret.add(slewRing);

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.55, 3.4), yellowMat);
    body.position.set(0, 1.0, -0.4);
    body.castShadow = true;
    craneTurret.add(body);

    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.1, 1.25), darkMat);
    counterweight.position.set(0, 0.85, -2.55);
    counterweight.castShadow = true;
    craneTurret.add(counterweight);

    const cabGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.72, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, opacity: 0.55, transparent: true, roughness: 0.2 }),
    );
    cabGlass.position.set(0.75, 1.25, 0.95);
    craneTurret.add(cabGlass);

    // Warning beacon light on roof
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.22, 8),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    beacon.position.set(-0.6, 1.9, -0.2);
    craneTurret.add(beacon);

    // Lattice steel boom arm (hinged inside turret)
    const craneBoom = new THREE.Group();
    craneBoom.position.set(0, 1.35, 0.95);
    const boomLen = 7.4;
    [-0.36, 0.36].forEach((bx) => {
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, boomLen), yellowMat);
      spar.position.set(bx, 0, boomLen / 2);
      spar.castShadow = true;
      craneBoom.add(spar);
    });
    for (let z = 0.8; z < boomLen - 0.3; z += 1.1) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.14), darkMat);
      strut.position.set(0, 0, z);
      craneBoom.add(strut);
    }
    const pulleyHead = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.42, 0.65), darkMat);
    pulleyHead.position.set(0, 0, boomLen);
    craneBoom.add(pulleyHead);

    // Hoist cable & heavy steel hook hanging vertically from boom tip
    const cableGroup = new THREE.Group();
    cableGroup.position.set(0, 0, boomLen);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 6), darkMat);
    cable.position.y = -1.5;
    cableGroup.add(cable);
    const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.38), hazardMat);
    hookBlock.position.y = -3.0;
    cableGroup.add(hookBlock);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 6, 10, Math.PI * 1.45), darkMat);
    hook.rotation.z = Math.PI * 0.7;
    hook.position.y = -3.32;
    cableGroup.add(hook);

    craneBoom.add(cableGroup);
    craneBoom.rotation.x = -0.58; // tilted up nicely
    cableGroup.rotation.x = 0.58; // counter-rotate so cable hangs straight down
    craneTurret.add(craneBoom);
    group.add(craneTurret);

    group.userData.craneTurret = craneTurret;
    group.userData.craneBoom = craneBoom;
    group.userData.craneCable = cableGroup;
    group.userData.craneOutriggers = outriggers;
  } else {
    // === OPEN FLATCAR ===
    [-CAR_WIDTH / 2 + 0.08, CAR_WIDTH / 2 - 0.08].forEach((sx) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, CAR_LENGTH - 0.6), sideArmorMat);
      skirt.position.set(sx, CAR_DECK_Y + 0.17, 0);
      skirt.castShadow = true;
      group.add(skirt);

      for (let rz = -4.4; rz <= 4.4; rz += 2.2) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.14), steelMat);
        rib.position.set(sx, CAR_DECK_Y + 0.18, rz);
        group.add(rib);
      }
    });
  }

  // Hanging tire on exterior chassis
  [-CAR_WIDTH / 2 + 0.04, CAR_WIDTH / 2 - 0.04].forEach((sx) => {
    const tire = makeHangingTire(steelMat);
    tire.scale.setScalar(0.8);
    tire.position.set(sx + (sx > 0 ? 0.16 : -0.16), 0.72, carIndex % 2 === 0 ? 2.4 : -2.4);
    group.add(tire);
  });

  const brakeWheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 10), crimsonMat);
  brakeWheel.position.set(1.65, CAR_DECK_Y + 0.48, -CAR_LENGTH / 2 + 0.12);
  group.add(brakeWheel);

  // Corner guard posts
  const postGeo = new THREE.BoxGeometry(0.18, 0.74, 0.18);
  [
    [-CAR_WIDTH / 2 + 0.12, -CAR_LENGTH / 2 + 0.2],
    [CAR_WIDTH / 2 - 0.12, -CAR_LENGTH / 2 + 0.2],
    [-CAR_WIDTH / 2 + 0.12, CAR_LENGTH / 2 - 0.2],
    [CAR_WIDTH / 2 - 0.12, CAR_LENGTH / 2 - 0.2],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(px, CAR_DECK_Y + 0.37, pz);
    post.castShadow = true;
    group.add(post);
  });

  // Gangway bridge & couplers
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.09, CAR_GAP + 0.45), steelMat);
  bridge.position.set(0, CAR_DECK_Y - 0.02, CAR_LENGTH / 2 + CAR_GAP / 2);
  bridge.receiveShadow = true;
  group.add(bridge);
  const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, CAR_GAP + 0.35), steelMat);
  coupler.position.set(0, 0.56, CAR_LENGTH / 2 + CAR_GAP / 2);
  group.add(coupler);

  // Drooping rubber air-brake hose loops between couplers
  const hoseMat = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.9, metalness: 0.1 });
  [-0.36, 0.36].forEach((hx) => {
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 5, 10, Math.PI), hoseMat);
    hose.rotation.z = Math.PI;
    hose.rotation.y = Math.PI / 2;
    hose.position.set(hx, 0.48, CAR_LENGTH / 2 + CAR_GAP / 2);
    group.add(hose);
  });

  // Boarding side steps & grab-iron ladder rungs
  [-CAR_WIDTH / 2 - 0.18, CAR_WIDTH / 2 + 0.18].forEach((sx) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 1.5), steelMat);
    step.position.set(sx, 0.45, 0);
    group.add(step);
    const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6), steelMat);
    grab.position.set(sx * 0.96, CAR_DECK_Y + 0.32, CAR_LENGTH / 2 - 0.42);
    group.add(grab);
  });

  // Bogie Trucks + coil spring accents
  const springMat = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.55, metalness: 0.65 });
  [-CAR_LENGTH / 2 + 2.1, CAR_LENGTH / 2 - 2.1].forEach((bz) => {
    [-TRACK_GAUGE / 2 - 0.16, TRACK_GAUGE / 2 + 0.16].forEach((bx) => {
      const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 2.4), steelMat);
      bogieFrame.position.set(bx, 0.46, bz);
      group.add(bogieFrame);
      [-0.28, 0.28].forEach((sz) => {
        const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 6), springMat);
        spring.position.set(bx, 0.44, bz + sz);
        group.add(spring);
      });
    });
  });
  [-CAR_LENGTH / 2 + 1.45, -CAR_LENGTH / 2 + 2.75, CAR_LENGTH / 2 - 2.75, CAR_LENGTH / 2 - 1.45].forEach(
    (wz) => {
      const wp = makeWheelPair(0.42, isMetroBlueCar);
      wp.position.set(0, 0.42, wz);
      group.add(wp);
      wheels.push(wp);
    },
  );

  return { group, wheels };
}

export function getBuildingSlotRotation(type: BuildingType, slotX: number): number {
  if (
    type === 'barricade_wood' ||
    type === 'barricade_steel' ||
    type === 'electric_fence' ||
    type === 'floodlight'
  ) {
    return slotX < 0 ? Math.PI : 0;
  }
  if (type === 'stove' || type === 'workbench' || type === 'bunk') {
    return slotX < 0 ? Math.PI / 2 : slotX > 0 ? -Math.PI / 2 : 0;
  }
  return 0;
}

export function buildBuildingMesh(
  type: BuildingType,
  textures: ProceduralTextureSet,
  ghost = false,
): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    color: 0x9c6b3b,
    roughness: 0.85,
    transparent: ghost,
    opacity: ghost ? 0.55 : 1,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x525b66,
    metalness: 0.78,
    roughness: 0.42,
    transparent: ghost,
    opacity: ghost ? 0.55 : 1,
  });

  switch (type) {
    case 'barricade_wood': {
      for (let i = 0; i < 3; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 1.55), woodMat);
        plank.position.set(0.08, 0.2 + i * 0.34, 0);
        plank.castShadow = !ghost;
        group.add(plank);
      }
      [-0.55, 0.55].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 0.22), woodMat);
        post.position.set(-0.04, 0.58, pz);
        post.castShadow = !ghost;
        group.add(post);
      });
      break;
    }
    case 'barricade_steel': {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.25, 1.6), metalMat);
      plate.position.set(0.08, 0.62, 0);
      plate.castShadow = !ghost;
      group.add(plate);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 1.55), metalMat);
      brace.position.set(-0.12, 0.14, 0);
      group.add(brace);
      for (let sz = -0.55; sz <= 0.56; sz += 0.36) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 5), metalMat);
        spike.position.set(0.22, 1.25, sz);
        spike.rotation.z = -0.45;
        group.add(spike);
      }
      break;
    }
    case 'electric_fence': {
      [-0.65, 0.65].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.45, 6), metalMat);
        post.position.set(0, 0.72, pz);
        post.castShadow = !ghost;
        group.add(post);
      });
      const wireMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.2,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });
      [0.45, 0.85, 1.25].forEach((wy) => {
        const wire = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.55), wireMat);
        wire.position.set(0, wy, 0);
        group.add(wire);
      });
      if (!ghost) {
        const arcHalo = makeHeliumHalo(textures, 0x22d3ee, 2.2, 0.42);
        arcHalo.position.set(0, 0.9, 0);
        arcHalo.userData.isGlow = true;
        arcHalo.userData.baseOpacity = 0.42;
        group.add(arcHalo);
      }
      break;
    }
    case 'workbench': {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.45), woodMat);
      top.position.y = 0.85;
      top.castShadow = !ghost;
      group.add(top);
      [
        [-0.45, -0.6],
        [0.45, -0.6],
        [-0.45, 0.6],
        [0.45, 0.6],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 0.14), metalMat);
        leg.position.set(lx, 0.41, lz);
        group.add(leg);
      });
      const vice = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), metalMat);
      vice.position.set(0.32, 1.02, 0.45);
      group.add(vice);
      break;
    }
    case 'stove': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.95, 10), metalMat);
      body.position.y = 0.48;
      body.castShadow = !ghost;
      group.add(body);
      const emberMat = new THREE.MeshStandardMaterial({
        color: 0xff5500,
        emissive: 0xff4500,
        emissiveIntensity: 2.6,
        transparent: ghost,
        opacity: ghost ? 0.5 : 1,
      });
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.12), emberMat);
      glow.position.set(0, 0.4, 0.46);
      group.add(glow);
      if (!ghost) {
        const stoveHalo = makeHeliumHalo(textures, 0xff7b29, 2.4, 0.55);
        stoveHalo.position.set(0, 0.45, 0.55);
        stoveHalo.userData.isGlow = true;
        stoveHalo.userData.baseOpacity = 0.55;
        group.add(stoveHalo);
      }
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.9, 8), metalMat);
      chimney.position.set(0, 1.35, -0.15);
      group.add(chimney);
      break;
    }
    case 'storage': {
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.78, 1.35), woodMat);
      chest.position.y = 0.39;
      chest.castShadow = !ghost;
      group.add(chest);
      const strap1 = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.8, 0.14), metalMat);
      strap1.position.set(0, 0.4, -0.4);
      const strap2 = strap1.clone();
      strap2.position.z = 0.4;
      group.add(strap1, strap2);
      break;
    }
    case 'bunk': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.25, 1.55), metalMat);
      frame.position.y = 0.28;
      group.add(frame);
      const mattressMat = new THREE.MeshStandardMaterial({
        color: 0x3b608c,
        roughness: 0.9,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 1.45), mattressMat);
      mattress.position.y = 0.46;
      mattress.castShadow = !ghost;
      group.add(mattress);
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.12, 0.34),
        new THREE.MeshStandardMaterial({
          color: 0xd6d3d1,
          roughness: 0.9,
          transparent: ghost,
          opacity: ghost ? 0.5 : 1,
        }),
      );
      pillow.position.set(0, 0.58, -0.48);
      group.add(pillow);
      break;
    }
    case 'turret': {
      const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 0.8, 8), metalMat);
      tripod.position.y = 0.4;
      tripod.castShadow = !ghost;
      group.add(tripod);
      const headGroup = new THREE.Group();
      headGroup.name = 'turretHead';
      headGroup.position.y = 0.92;
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.72), metalMat);
      headGroup.add(receiver);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.07, 0.85, 8),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.9,
          roughness: 0.25,
          transparent: ghost,
          opacity: ghost ? 0.5 : 1,
        }),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.04, 0.65);
      headGroup.add(barrel);
      const ammoBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.3),
        new THREE.MeshStandardMaterial({
          color: 0x4d7c0f,
          roughness: 0.6,
          transparent: ghost,
          opacity: ghost ? 0.5 : 1,
        }),
      );
      ammoBox.position.set(0.32, -0.04, 0);
      headGroup.add(ammoBox);
      group.add(headGroup);
      break;
    }
    case 'generator': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 1.1), metalMat);
      base.position.y = 0.28;
      base.castShadow = !ghost;
      group.add(base);
      const panelMat = new THREE.MeshStandardMaterial({
        color: 0x0c4a6e,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        metalness: 0.6,
        roughness: 0.18,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 1.25), panelMat);
      panel.position.set(0, 0.76, 0);
      panel.rotation.x = 0.28;
      panel.castShadow = !ghost;
      group.add(panel);
      break;
    }
    case 'floodlight': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.65, 8), metalMat);
      pole.position.y = 0.82;
      pole.castShadow = !ghost;
      group.add(pole);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.28, 0.44),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 2.8,
          transparent: ghost,
          opacity: ghost ? 0.55 : 1,
        }),
      );
      lamp.position.set(0.14, 1.68, 0);
      lamp.rotation.z = -0.35;
      group.add(lamp);
      if (!ghost) {
        const halo = makeHeliumHalo(textures, 0xfef08a, 3.4, 0.72);
        halo.position.set(0.22, 1.66, 0);
        halo.userData.isFloodGlow = true;
        halo.userData.baseOpacity = 0.72;
        group.add(halo);

        const cone = makeVolumetricBeam(textures, 0xfef08a, 0.2, 2.25, 3.9, 0.18);
        cone.position.set(0.2, 1.64, 0);
        cone.rotation.z = 0.42;
        cone.userData.isFloodGlow = true;
        cone.userData.baseOpacity = 0.18;
        group.add(cone);
      }
      break;
    }
    case 'planter': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 1.48), woodMat);
      box.position.y = 0.21;
      box.castShadow = !ghost;
      group.add(box);

      const soilMat = new THREE.MeshStandardMaterial({
        color: 0x3b2718,
        roughness: 0.96,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 1.32), soilMat);
      soil.position.y = 0.41;
      group.add(soil);

      const cornerGeo = new THREE.BoxGeometry(0.12, 0.46, 0.12);
      [
        [-0.55, -0.7],
        [0.55, -0.7],
        [-0.55, 0.7],
        [0.55, 0.7],
      ].forEach(([cx, cz]) => {
        const bracket = new THREE.Mesh(cornerGeo, metalMat);
        bracket.position.set(cx, 0.23, cz);
        group.add(bracket);
      });

      const sproutMat = new THREE.MeshStandardMaterial({
        color: 0x84cc16,
        roughness: 0.85,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });
      const leafMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        roughness: 0.82,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });
      const ripeMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x854d0e,
        emissiveIntensity: 0.35,
        roughness: 0.6,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
      });

      const cropSpots: Array<[number, number]> = [
        [-0.26, -0.38],
        [0.26, -0.38],
        [-0.26, 0.0],
        [0.26, 0.0],
        [-0.26, 0.38],
        [0.26, 0.38],
      ];

      // Stage 1: tiny sprouts
      const stage1 = new THREE.Group();
      stage1.name = 'cropStage1';
      cropSpots.forEach(([sx, sz]) => {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), sproutMat);
        sp.position.set(sx, 0.54, sz);
        stage1.add(sp);
      });
      stage1.visible = ghost;
      group.add(stage1);

      // Stage 2: leafy green stalks
      const stage2 = new THREE.Group();
      stage2.name = 'cropStage2';
      cropSpots.forEach(([sx, sz]) => {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), leafMat);
        bush.position.set(sx, 0.58, sz);
        bush.scale.set(1, 1.35, 1);
        stage2.add(bush);
      });
      stage2.visible = false;
      group.add(stage2);

      // Stage 3: lush ripe harvestable veggies & blossoms
      const stage3 = new THREE.Group();
      stage3.name = 'cropStage3';
      cropSpots.forEach(([sx, sz]) => {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), leafMat);
        bush.position.set(sx, 0.65, sz);
        bush.scale.set(1.1, 1.4, 1.1);
        stage3.add(bush);
        const blossom = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), ripeMat);
        blossom.position.set(sx + 0.04, 0.84, sz - 0.03);
        stage3.add(blossom);
      });
      stage3.visible = false;
      group.add(stage3);
      break;
    }
  }

  return group;
}

export function buildCharacterMesh(opts: {
  kind: 'player' | 'npc' | 'zombie' | 'sprinter' | 'brute' | 'bandit' | 'sniper';
  shirtColor?: string;
  contactShadowTexture: THREE.Texture;
}): ArticulatedCharacter {
  const { kind, shirtColor, contactShadowTexture } = opts;
  const group = new THREE.Group();
  const hitMaterials: THREE.MeshStandardMaterial[] = [];

  const isZombieLike = kind === 'zombie' || kind === 'sprinter' || kind === 'brute';
  const isBanditLike = kind === 'bandit' || kind === 'sniper';

  const jacketHex =
    kind === 'player'
      ? 0xd97706
      : kind === 'npc'
        ? shirtColor || '#3b82f6'
        : kind === 'sniper'
          ? 0x1e293b
          : kind === 'bandit'
            ? 0x7f1d1d
            : kind === 'sprinter'
              ? 0x5c3a3a
              : kind === 'brute'
                ? 0x3b443b
                : 0x4b5e47;
  const skinHex = isZombieLike ? 0x6f8769 : 0xd6a580;
  const pantsHex = isZombieLike ? 0x2d332c : 0x29323c;

  const torsoMat = new THREE.MeshStandardMaterial({
    color: jacketHex,
    roughness: 0.75,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.7,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsHex,
    roughness: 0.85,
  });
  hitMaterials.push(torsoMat, skinMat);

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    }),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  group.add(shadowMesh);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.62, 0);
  const legGeo = new THREE.BoxGeometry(0.22, 0.62, 0.24);
  const lLegMesh = new THREE.Mesh(legGeo, pantsMat);
  lLegMesh.position.y = -0.31;
  lLegMesh.castShadow = true;
  leftLeg.add(lLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.62, 0);
  const rLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rLegMesh.position.y = -0.31;
  rLegMesh.castShadow = true;
  rightLeg.add(rLegMesh);
  group.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), torsoMat);
  torso.position.y = 0.96;
  torso.castShadow = true;
  group.add(torso);

  if (kind === 'player' || kind === 'npc') {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.48, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x4b4237, roughness: 0.88 }),
    );
    pack.position.set(0, 0.98, -0.26);
    pack.castShadow = true;
    group.add(pack);
  } else if (isBanditLike || kind === 'brute') {
    const armor = new THREE.Mesh(
      new THREE.BoxGeometry(kind === 'brute' ? 0.72 : 0.6, 0.48, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x3f3f46, metalness: 0.75, roughness: 0.4 }),
    );
    armor.position.set(0, 1.0, 0);
    group.add(armor);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  skull.position.y = 0.19;
  skull.castShadow = true;
  head.add(skull);

  if (kind === 'player' || kind === 'npc') {
    const goggles = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.11, 0.1),
      new THREE.MeshStandardMaterial({
        color: kind === 'player' ? 0x38bdf8 : 0xfbbf24,
        emissive: kind === 'player' ? 0x0284c7 : 0xb45309,
        emissiveIntensity: 0.6,
        roughness: 0.2,
      }),
    );
    goggles.position.set(0, 0.23, 0.18);
    head.add(goggles);
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.12, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }),
    );
    cap.position.set(0, 0.39, 0);
    head.add(cap);
  } else if (isBanditLike) {
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.2, 0.4),
      new THREE.MeshStandardMaterial({ color: kind === 'sniper' ? 0x18181b : 0x991b1b, roughness: 0.7 }),
    );
    mask.position.set(0, 0.13, 0.02);
    head.add(mask);
    if (kind === 'sniper') {
      const optic = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 2.0 }),
      );
      optic.position.set(0.09, 0.24, 0.2);
      head.add(optic);
    }
  } else {
    const eyeMat = new THREE.MeshStandardMaterial({
      color: kind === 'sprinter' ? 0xfbbf24 : 0xef4444,
      emissive: kind === 'sprinter' ? 0xf59e0b : 0xdc2626,
      emissiveIntensity: kind === 'sprinter' ? 2.4 : 1.5,
    });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.05), eyeMat);
    eyeL.position.set(-0.09, 0.22, 0.19);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.09;
    head.add(eyeL, eyeR);
  }
  group.add(head);

  const armGeo = new THREE.BoxGeometry(0.18, 0.56, 0.2);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 1.24, 0);
  const lArmMesh = new THREE.Mesh(armGeo, torsoMat);
  lArmMesh.position.y = -0.24;
  lArmMesh.castShadow = true;
  leftArm.add(lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 1.24, 0);
  const rArmMesh = new THREE.Mesh(armGeo, torsoMat);
  rArmMesh.position.y = -0.24;
  rArmMesh.castShadow = true;
  rightArm.add(rArmMesh);

  const weaponMesh = new THREE.Group();
  weaponMesh.position.set(0, -0.44, 0.18);
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.85,
    roughness: 0.3,
  });
  const gunLen = kind === 'sniper' ? 0.95 : 0.52;
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, gunLen), gunMat);
  gunBody.position.z = gunLen * 0.45;
  weaponMesh.add(gunBody);
  if (isZombieLike) {
    weaponMesh.visible = false;
    leftArm.rotation.x = -Math.PI / 2.2;
    rightArm.rotation.x = -Math.PI / 2.2;
  } else {
    rightArm.rotation.x = -Math.PI / 2.5;
  }
  rightArm.add(weaponMesh);
  group.add(leftArm, rightArm);

  if (kind === 'brute') {
    group.scale.set(1.32, 1.26, 1.32);
  } else if (kind === 'sprinter') {
    group.scale.set(0.92, 0.95, 0.92);
  }

  return {
    group,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    head,
    weaponMesh,
    hitMaterials,
    shadowMesh,
  };
}

export function attachPlayerFlashlightRig(
  character: ArticulatedCharacter,
  textures: ProceduralTextureSet,
): {
  rig: THREE.Group;
  haloMat: THREE.SpriteMaterial;
  beamMat: THREE.MeshBasicMaterial;
} {
  const rig = new THREE.Group();
  rig.position.set(-0.24, 1.08, 0.24);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.3 }),
  );
  body.rotation.x = Math.PI / 2;
  rig.add(body);

  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 3.0,
    }),
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.13;
  rig.add(lens);

  const halo = makeHeliumHalo(textures, 0xfff3c4, 1.65, 0.55);
  halo.position.z = 0.18;
  rig.add(halo);

  const beam = makeVolumetricBeam(textures, 0xfff1c9, 0.1, 2.1, 9.5, 0.16);
  beam.position.set(0, -0.04, 0.16);
  beam.rotation.x = -Math.PI / 2;
  rig.add(beam);

  character.group.add(rig);

  return {
    rig,
    haloMat: halo.material as THREE.SpriteMaterial,
    beamMat: beam.material as THREE.MeshBasicMaterial,
  };
}

export function buildTrackObstacleMesh(
  kind: ObstacleKind,
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    color: 0x6b4728,
    roughness: 0.92,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x573a2c,
    metalness: 0.6,
    roughness: 0.6,
  });

  if (kind === 'fallen_log') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 5.2, 8), woodMat);
    trunk.rotation.z = Math.PI / 2;
    trunk.rotation.y = 0.18;
    trunk.position.set(0, 0.52, 0);
    trunk.castShadow = true;
    group.add(trunk);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.4, 6), woodMat);
    branch.rotation.set(0.4, 0.5, 1.1);
    branch.position.set(0.8, 0.85, 0.5);
    group.add(branch);
  } else if (kind === 'bandit_barricade') {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 0.55), steelMat);
    beam.position.set(0, 0.55, 0);
    beam.castShadow = true;
    group.add(beam);
    for (let sx = -1.8; sx <= 1.8; sx += 0.9) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.15, 4), steelMat);
      spike.rotation.x = -0.55;
      spike.position.set(sx, 0.95, 0.25);
      group.add(spike);
    }
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.95, 8),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 }),
    );
    barrel.position.set(-1.4, 0.48, -0.45);
    group.add(barrel);
  } else {
    // derailed_wagon
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 1.65, 2.6),
      new THREE.MeshStandardMaterial({ map: textures.crimsonArmor, roughness: 0.78 }),
    );
    box.position.set(0, 0.95, 0);
    box.rotation.set(0.24, 0.35, -0.18);
    box.castShadow = true;
    group.add(box);
  }
  return group;
}

export interface ParallelTrainModel {
  group: THREE.Group;
  locoGroup: THREE.Group;
  carGroups: THREE.Group[];
  banditTurretHeads: THREE.Object3D[];
  wheels: THREE.Object3D[];
}

export function buildParallelTrain(
  type: 'market' | 'bandit',
  textures: ProceduralTextureSet,
): ParallelTrainModel {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const carGroups: THREE.Group[] = [];
  const banditTurretHeads: THREE.Object3D[] = [];

  // Market uses Metro Classic Steam, Bandit uses Armored Heavy Diesel Plow with Cowcatcher!
  const loco = buildLocomotive(type === 'market' ? 'steam' : 'diesel', textures, type === 'bandit');
  loco.group.position.set(0, 0, 0);
  if (type === 'bandit') {
    // Darken bandit locomotive with menacing rust-black spikes
    loco.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.emissiveIntensity < 0.2) {
          mesh.material = mat.clone();
          (mesh.material as THREE.MeshStandardMaterial).color.multiplyScalar(0.68);
        }
      }
    });
  }
  group.add(loco.group);
  wheels.push(...loco.wheels);

  const darkSteelMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x333840,
    metalness: 0.78,
    roughness: 0.42,
  });

  for (let i = 0; i < 2; i++) {
    const car = buildTrainCar(i, textures, 'flatcar');
    const carHolder = new THREE.Group();
    carHolder.position.set(0, 0, getCarCenterZ(i));
    car.group.position.set(0, 0, 0);
    carHolder.add(car.group);
    wheels.push(...car.wheels);

    if (type === 'market') {
      const canopyMat = new THREE.MeshStandardMaterial({
        color: i === 0 ? 0x059669 : 0xd97706,
        roughness: 0.85,
      });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 5.2), canopyMat);
      canopy.position.set(0, CAR_DECK_Y + 2.35, 0);
      canopy.castShadow = true;
      carHolder.add(canopy);
      [
        [-1.7, -2.2],
        [1.7, -2.2],
        [-1.7, 2.2],
        [1.7, 2.2],
      ].forEach(([px, pz]) => {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 2.35, 6),
          new THREE.MeshStandardMaterial({ color: 0x475569 }),
        );
        pole.position.set(px, CAR_DECK_Y + 1.18, pz);
        carHolder.add(pole);
      });
      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 3.0,
        }),
      );
      lantern.position.set(0, CAR_DECK_Y + 2.1, 0);
      carHolder.add(lantern);

      const lanternHalo = makeHeliumHalo(textures, 0xfef08a, 2.8, 0.65);
      lanternHalo.position.set(0, CAR_DECK_Y + 2.1, 0);
      lanternHalo.userData.isGlow = true;
      carHolder.add(lanternHalo);
    } else {
      // Heavy Armed Raider Armored Combat Car (Twin Turrets + Spiked Skirts + Red Flares)
      const shieldMat = new THREE.MeshStandardMaterial({
        map: textures.crimsonArmor,
        color: 0x7f1d1d,
        metalness: 0.72,
        roughness: 0.45,
      });
      const sideShield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 8.8), shieldMat);
      sideShield.position.set(-CAR_WIDTH / 2 + 0.16, CAR_DECK_Y + 0.78, 0);
      sideShield.castShadow = true;
      carHolder.add(sideShield);

      // Jagged anti-boarding & ramming spikes facing the player track
      for (let sz = -3.8; sz <= 3.8; sz += 1.5) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 4), darkSteelMat);
        spike.rotation.z = Math.PI / 2;
        spike.position.set(-CAR_WIDTH / 2 - 0.32, CAR_DECK_Y + 0.9, sz);
        carHolder.add(spike);
      }

      // Armored rotating roof gun turret on each enemy car!
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.55, 8), darkSteelMat);
      pedestal.position.set(0, CAR_DECK_Y + 0.28, 0);
      carHolder.add(pedestal);

      const turretHead = new THREE.Group();
      turretHead.name = 'banditTurretHead';
      turretHead.position.set(0, CAR_DECK_Y + 0.78, 0);

      const casemate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 1.35), shieldMat);
      casemate.castShadow = true;
      turretHead.add(casemate);

      [-0.2, 0.2].forEach((bx) => {
        const gunTube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 8), darkSteelMat);
        gunTube.rotation.x = Math.PI / 2;
        gunTube.position.set(bx, 0.05, 0.92);
        gunTube.castShadow = true;
        turretHead.add(gunTube);
      });

      const redEye = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.16, 0.18),
        new THREE.MeshStandardMaterial({
          color: 0xf87171,
          emissive: 0xef4444,
          emissiveIntensity: 3.0,
        }),
      );
      redEye.position.set(0, 0.26, 0.65);
      turretHead.add(redEye);

      carHolder.add(turretHead);
      banditTurretHeads.push(turretHead);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.35, 8),
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xdc2626,
          emissiveIntensity: 3.4,
        }),
      );
      beacon.position.set(0.95, CAR_DECK_Y + 1.35, -3.6);
      carHolder.add(beacon);

      const beaconHalo = makeHeliumHalo(textures, 0xef4444, 3.0, 0.68);
      beaconHalo.position.set(0.95, CAR_DECK_Y + 1.4, -3.6);
      beaconHalo.userData.isGlow = true;
      carHolder.add(beaconHalo);
    }

    group.add(carHolder);
    carGroups.push(carHolder);
  }

  return { group, locoGroup: loco.group, carGroups, banditTurretHeads, wheels };
}

export function buildScavengeNodeMesh(
  kind: 'wreck' | 'crate' | 'coal' | 'timber',
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x6b4432,
    metalness: 0.6,
    roughness: 0.65,
  });

  if (kind === 'wreck') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.5), metalMat);
    hull.position.y = 0.45;
    hull.rotation.y = 0.35;
    hull.castShadow = true;
    group.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.35), metalMat);
    cabin.position.set(-0.2, 1.1, 0);
    cabin.rotation.y = 0.35;
    cabin.castShadow = true;
    group.add(cabin);
  } else if (kind === 'crate') {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.9, 1.1),
      new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: 0xb4844b, roughness: 0.8 }),
    );
    crate.position.y = 0.45;
    crate.castShadow = true;
    group.add(crate);
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.14, 0.14, 1.14),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
    );
    band.position.y = 0.72;
    group.add(band);
  } else if (kind === 'coal') {
    const coalMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e22,
      roughness: 0.9,
      metalness: 0.15,
    });
    [
      [0, 0.4, 0, 0.7],
      [-0.45, 0.25, 0.3, 0.45],
      [0.45, 0.28, -0.25, 0.48],
    ].forEach(([cx, cy, cz, rad]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), coalMat);
      rock.position.set(cx, cy, cz);
      rock.castShadow = true;
      group.add(rock);
    });
  } else {
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodDeck,
      color: 0x7c5333,
      roughness: 0.9,
    });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.6, 7), woodMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.2 + (i === 2 ? 0.3 : 0), (i - 1) * 0.22);
      log.castShadow = true;
      group.add(log);
    }
  }

  return group;
}

export function buildWastelandLandmark(
  kind:
    | 'derailed_car'
    | 'bridge_ruin'
    | 'signal_gantry'
    | 'rubble_pile'
    | 'parked_train'
    | 'small_fort_workshop'
    | 'farmland'
    | 'yard_gantry'
    | 'station_fortress'
    | 'ruined_building'
    | 'war_torn_zone'
    | 'overgrown_grove'
    | 'abandoned_convoy'
    | 'watch_ruin',
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x5c3a2b,
    roughness: 0.78,
    metalness: 0.45,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x595752,
    roughness: 0.95,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0x9c8b68,
    roughness: 0.95,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    color: 0x7c5333,
    roughness: 0.9,
  });

  if (kind === 'derailed_car') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.3, 7.2),
      new THREE.MeshStandardMaterial({ map: textures.auroraGreen, roughness: 0.75 }),
    );
    body.position.set(0, 1.15, 0);
    body.rotation.set(0.08, 0.24, -0.28);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
  } else if (kind === 'bridge_ruin') {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.5, 2.4), concreteMat);
    pillar.position.y = 2.75;
    pillar.castShadow = true;
    group.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 2.8), concreteMat);
    cap.position.y = 5.4;
    cap.rotation.z = 0.08;
    cap.castShadow = true;
    group.add(cap);
    const rebar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.14), steelMat);
    rebar.position.set(2.8, 5.6, 0.3);
    rebar.rotation.z = -0.25;
    group.add(rebar);
  } else if (kind === 'rubble_pile') {
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x6f4234, roughness: 0.96 });
    const slabOffsets: Array<[number, number, number, number, number, number]> = [
      [0, 0.45, 0, 2.8, 0.55, 2.1],
      [-1.1, 0.65, 0.7, 1.7, 0.65, 1.4],
      [1.2, 0.35, -0.8, 1.9, 0.5, 1.6],
      [0.2, 0.95, 0.1, 1.4, 0.45, 1.2],
    ];
    slabOffsets.forEach(([x, y, z, w, h, d], idx) => {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        idx % 2 === 0 ? concreteMat : brickMat,
      );
      slab.position.set(x, y, z);
      slab.rotation.set(0.18 * (idx - 1), idx * 0.6, -0.15 * idx);
      slab.castShadow = true;
      slab.receiveShadow = true;
      group.add(slab);
    });
    for (let i = 0; i < 3; i++) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.6), steelMat);
      girder.position.set(-0.6 + i * 0.7, 0.9, 0);
      girder.rotation.set(0.45, 0.3 * i, 0.2);
      group.add(girder);
    }
  } else if (kind === 'farmland') {
    // Post-apocalyptic farmland plot with soil furrows, crop rows, wooden fence & barn/silo
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.96 });
    const cropGreenMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85 });
    const wheatMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.88 });

    // Wooden fence perimeter
    for (let fz = -6; fz <= 6; fz += 3) {
      [-5.2, 5.2].forEach((fx) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), woodMat);
        post.position.set(fx, 0.48, fz);
        group.add(post);
      });
    }
    [-5.2, 5.2].forEach((fx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 12.4), woodMat);
      rail.position.set(fx, 0.72, 0);
      group.add(rail);
    });

    // 4 soil rows with alternating green veggies & golden grain
    for (let r = -3; r <= 3; r += 2) {
      const furrow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 10.5), soilMat);
      furrow.position.set(r, 0.09, 0);
      furrow.receiveShadow = true;
      group.add(furrow);

      for (let cz = -4.2; cz <= 4.2; cz += 1.4) {
        const plant = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.32, 0),
          r < 0 ? cropGreenMat : wheatMat,
        );
        plant.position.set(r, 0.36, cz);
        plant.scale.set(1.1, 1.35, 1.1);
        plant.castShadow = true;
        group.add(plant);
      }
    }

    // Small weathered farm shed + water barrel
    const shed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.0), woodMat);
    shed.position.set(-2.8, 1.1, -6.8);
    shed.castShadow = true;
    group.add(shed);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 0.9, 4),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-2.8, 2.65, -6.8);
    group.add(roof);
  } else if (kind === 'yard_gantry') {
    // Overhead railway yard gantry crane + stacked freight containers
    const legGeo = new THREE.BoxGeometry(0.45, 7.2, 0.45);
    [
      [-3.4, -3.5],
      [3.4, -3.5],
      [-3.4, 3.5],
      [3.4, 3.5],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx, 3.6, lz);
      leg.castShadow = true;
      group.add(leg);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.65, 7.4), steelMat);
    beam.position.set(0, 7.2, 0);
    beam.castShadow = true;
    group.add(beam);
    const container = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.5, 6.2),
      new THREE.MeshStandardMaterial({ map: textures.metroBlue, roughness: 0.78 }),
    );
    container.position.set(0, 1.25, 0);
    container.castShadow = true;
    group.add(container);
  } else if (kind === 'parked_train') {
    // Siding gravel bed + rusted rails + abandoned weathered tank car & boxcar
    const ballast = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 30),
      new THREE.MeshStandardMaterial({ color: 0x302d2a, roughness: 0.95 }),
    );
    ballast.rotation.x = -Math.PI / 2;
    ballast.position.y = 0.02;
    group.add(ballast);

    [-TRACK_GAUGE / 2, TRACK_GAUGE / 2].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 29), steelMat);
      rail.position.set(rx, 0.1, 0);
      group.add(rail);
    });

    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.32, 1.32, 10.2, 10),
      new THREE.MeshStandardMaterial({ map: textures.crimsonArmor, color: 0x6c423b, roughness: 0.85 }),
    );
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 1.75, -7.2);
    tank.castShadow = true;
    group.add(tank);

    const car2 = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 2.6, 10.8),
      new THREE.MeshStandardMaterial({ map: textures.auroraGreen, color: 0x4b5c49, roughness: 0.88 }),
    );
    car2.position.set(0, 1.8, 5.8);
    car2.castShadow = true;
    group.add(car2);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.24, 11.0), steelMat);
    roof.position.set(0, 3.12, 5.8);
    group.add(roof);
  } else if (kind === 'small_fort_workshop') {
    // Corrugated steel roadside workshop + sandbag defensive wall + forge glow
    const pad = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.18, 9.5), concreteMat);
    pad.position.y = 0.09;
    pad.receiveShadow = true;
    group.add(pad);

    const shed = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.9, 6.0), steelMat);
    shed.position.set(-0.6, 1.6, 0);
    shed.castShadow = true;
    shed.receiveShadow = true;
    group.add(shed);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.28, 6.6),
      new THREE.MeshStandardMaterial({ map: textures.auroraGreen, roughness: 0.8 }),
    );
    roof.position.set(-0.6, 3.15, 0);
    roof.rotation.z = 0.1;
    roof.castShadow = true;
    group.add(roof);

    // Sandbag front cover facing track
    for (let z = -3.6; z <= 3.6; z += 1.2) {
      const sb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 1.05), sandbagMat);
      sb.position.set(3.1, 0.55, z);
      sb.castShadow = true;
      group.add(sb);
    }

    // Outside workbench & warm lantern
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.8), woodMat);
    bench.position.set(2.0, 0.55, -1.6);
    group.add(bench);

    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.42, 0.32),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 2.8,
      }),
    );
    lantern.position.set(1.9, 2.2, 1.8);
    group.add(lantern);

    const workshopHalo = makeHeliumHalo(textures, 0xf97316, 2.6, 0.6);
    workshopHalo.position.set(1.9, 2.2, 1.8);
    workshopHalo.userData.isGlow = true;
    group.add(workshopHalo);
  } else if (kind === 'ruined_building') {
    // Collapsed multi-story concrete/brick apartment shell with blown-out windows, rebar & creeping moss
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x6b4032, roughness: 0.96 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.9 });
    const slabBase = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 10.5), concreteMat);
    slabBase.position.y = 0.11;
    slabBase.receiveShadow = true;
    group.add(slabBase);

    // Standing jagged corner walls with window cutouts simulated by dark recessed voids
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 8.8), brickMat);
    w1.position.set(-4.9, 3.1, -0.4);
    w1.castShadow = true;
    w1.receiveShadow = true;
    group.add(w1);

    const w2 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.8, 0.85), concreteMat);
    w2.position.set(-0.4, 2.4, -4.6);
    w2.castShadow = true;
    w2.receiveShadow = true;
    group.add(w2);

    const w3 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.8, 4.8), brickMat);
    w3.position.set(4.5, 1.4, -2.5);
    w3.castShadow = true;
    group.add(w3);

    // Dark window openings along standing walls
    const winVoidMat = new THREE.MeshBasicMaterial({ color: 0x111317 });
    [-2.4, 0.4, 3.0].forEach((wz) => {
      [2.1, 4.4].forEach((wy) => {
        if (wy > 3.5 && wz > 1.8) return;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 1.1), winVoidMat);
        win.position.set(-4.9, wy, wz);
        group.add(win);
      });
    });
    [-2.6, 0.2, 2.8].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 0.92), winVoidMat);
      win.position.set(wx, 2.6, -4.6);
      group.add(win);
    });

    // Collapsed angled floor slab & twisted rebar
    const collapsed = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 5.4), concreteMat);
    collapsed.position.set(-0.8, 1.85, 0.2);
    collapsed.rotation.set(0.32, 0.08, -0.28);
    collapsed.castShadow = true;
    collapsed.receiveShadow = true;
    group.add(collapsed);

    for (let i = 0; i < 4; i++) {
      const rod = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.1), steelMat);
      rod.position.set(-4.5 + i * 2.2, 5.0 + (i % 2) * 0.8, -4.6);
      rod.rotation.set(0.2 * (i - 1.5), 0, -0.35 + i * 0.15);
      group.add(rod);
    }

    // Scattered rubble & moss overgrowth reclaiming the ruin
    for (let i = 0; i < 6; i++) {
      const chunk = new THREE.Mesh(
        new THREE.BoxGeometry(0.9 + (i % 3) * 0.5, 0.45 + (i % 2) * 0.3, 0.8 + (i % 2) * 0.4),
        i % 2 === 0 ? brickMat : concreteMat,
      );
      chunk.position.set(-2.5 + (i % 4) * 2.1, 0.28, 1.4 + Math.floor(i / 3) * 2.2);
      chunk.rotation.set(0.2, i * 0.8, -0.15);
      chunk.castShadow = true;
      group.add(chunk);
    }
    [
      [-5.1, 0.55, 2.6, 0.9],
      [3.8, 0.45, 2.9, 1.1],
      [-2.1, 0.5, 4.4, 0.85],
    ].forEach(([mx, my, mz, ms]) => {
      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(ms, 0), mossMat);
      shrub.position.set(mx, my, mz);
      shrub.scale.set(1.2, 0.75, 1.1);
      shrub.castShadow = true;
      group.add(shrub);
    });
  } else if (kind === 'war_torn_zone') {
    // Bombed-out battlefield: cratered dirt, wrecked tank hull, sandbag parapet, barbed stakes & smoldering embers
    const sootMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.98 });
    const tankWreckMat = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      color: 0x45493a,
      roughness: 0.88,
      metalness: 0.5,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: 0xff6b24,
      transparent: true,
      opacity: 0.82,
    });
    emberMat.userData.baseOpacity = 0.82;

    // Blast crater depressions
    [
      [0, 0, 3.6],
      [-4.2, 3.2, 2.3],
      [4.5, -2.8, 2.1],
    ].forEach(([cx, cz, cr]) => {
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(cr, 12), sootMat);
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.set(cx, 0.03, cz);
      scorch.receiveShadow = true;
      group.add(scorch);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(cr * 0.9, 0.28, 5, 12), concreteMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cx, 0.05, cz);
      rim.receiveShadow = true;
      group.add(rim);
    });

    // Knocked-out rusted tank wreck tilted beside crater
    const wreck = new THREE.Group();
    wreck.position.set(-1.6, 0.55, -2.6);
    wreck.rotation.set(0.12, 0.72, -0.18);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 4.4), tankWreckMat);
    hull.castShadow = true;
    wreck.add(hull);
    const tur = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 1.9), tankWreckMat);
    tur.position.set(0.1, 0.85, -0.2);
    tur.rotation.y = 0.48;
    tur.castShadow = true;
    wreck.add(tur);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.8, 6), steelMat);
    tube.rotation.x = Math.PI / 2 + 0.18;
    tube.position.set(0.6, 0.92, 1.4);
    wreck.add(tube);
    group.add(wreck);

    // Curved sandbag trench nest & tilted wooden tank-trap stakes
    for (let i = 0; i < 6; i++) {
      const a = -0.8 + i * 0.32;
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.52), sandbagMat);
      bag.position.set(3.2 + Math.sin(a) * 2.1, 0.21, 2.4 + Math.cos(a) * 1.4);
      bag.rotation.y = a;
      bag.castShadow = true;
      group.add(bag);
    }
    for (let i = 0; i < 4; i++) {
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.18), woodMat);
      stake.position.set(-4.6 + i * 1.4, 0.55, 4.6 - (i % 2) * 0.7);
      stake.rotation.set(0.35, i * 0.6, -0.28);
      stake.castShadow = true;
      group.add(stake);
    }

    // Charred dead tree stumps + faint glowing smoldering embers
    [
      [5.4, 0.9, -4.4],
      [-5.6, 1.1, -1.2],
    ].forEach(([tx, ty, tz]) => {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, ty * 2, 6), sootMat);
      stump.position.set(tx, ty, tz);
      stump.rotation.z = 0.12;
      stump.castShadow = true;
      group.add(stump);
    });
    const emberHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.lightHalo,
        color: 0xff6b24,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    emberHalo.position.set(-1.3, 1.1, -2.5);
    emberHalo.scale.set(4.5, 4.5, 1);
    emberHalo.userData.isGlow = true;
    emberHalo.userData.baseOpacity = 0.65;
    group.add(emberHalo);
    const emberDot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), emberMat);
    emberDot.position.set(-1.4, 0.9, -2.4);
    emberDot.userData.isGlow = true;
    group.add(emberDot);
  } else if (kind === 'overgrown_grove') {
    // Lush overgrown clearing: mossy stone ruins, vine-draped arch, dense ferns & wildflowers
    const mossFloorMat = new THREE.MeshStandardMaterial({ color: 0x2f4318, roughness: 0.96 });
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x3f6e1c, roughness: 0.88 });
    const brightFernMat = new THREE.MeshStandardMaterial({ color: 0x5c8f29, roughness: 0.85 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.7 });

    const floor = new THREE.Mesh(new THREE.CircleGeometry(6.8, 12), mossFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.025;
    floor.receiveShadow = true;
    group.add(floor);

    // Ancient mossy stone archway
    [-2.4, 2.4].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.2, 0.95), concreteMat);
      col.position.set(px, 2.1, -1.2);
      col.castShadow = true;
      group.add(col);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 1.15), concreteMat);
    lintel.position.set(0, 4.4, -1.2);
    lintel.rotation.z = -0.04;
    lintel.castShadow = true;
    group.add(lintel);

    // Hanging vine curtains & dense fern/shrub clusters
    [-2.1, -0.6, 1.2, 2.5].forEach((vx, idx) => {
      const vine = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2 + (idx % 2) * 0.9, 0.3), fernMat);
      vine.position.set(vx, 3.2 - (idx % 2) * 0.3, -0.65);
      group.add(vine);
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rad = 2.6 + (i % 3) * 1.4;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.75 + (i % 2) * 0.35, 0),
        i % 2 === 0 ? fernMat : brightFernMat,
      );
      bush.position.set(Math.cos(a) * rad, 0.55, Math.sin(a) * rad);
      bush.scale.set(1.25, 0.8, 1.15);
      bush.castShadow = true;
      group.add(bush);
    }
    // Tiny scattered yellow wildflower flecks
    for (let i = 0; i < 7; i++) {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), flowerMat);
      fl.position.set(-3.2 + i * 1.05, 0.28, 1.6 + Math.sin(i * 1.8) * 1.8);
      group.add(fl);
    }
    // Fallen moss-covered stone block
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), concreteMat);
    boulder.position.set(1.1, 0.52, 2.4);
    boulder.scale.set(1.4, 0.65, 1.1);
    boulder.castShadow = true;
    group.add(boulder);
  } else if (kind === 'abandoned_convoy') {
    // Cracked asphalt stretch + rusted military cargo truck + flipped sedan + scattered crates
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltRoad,
      roughness: 0.92,
      metalness: 0.04,
    });
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5838, roughness: 0.84, metalness: 0.32 });
    const sedanMat = new THREE.MeshStandardMaterial({ color: 0x7a4236, roughness: 0.82, metalness: 0.45 });

    const road = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 18.0), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.03;
    road.receiveShadow = true;
    group.add(road);

    // Abandoned military truck cab + tarp bed
    const truck = new THREE.Group();
    truck.position.set(-0.6, 0, -2.5);
    truck.rotation.y = 0.16;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.65, 2.0), oliveMat);
    cab.position.set(0, 1.15, 2.2);
    cab.castShadow = true;
    truck.add(cab);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.9, 4.0), oliveMat);
    bed.position.set(0, 1.35, -1.0);
    bed.castShadow = true;
    truck.add(bed);
    [
      [-1.0, 2.1],
      [1.0, 2.1],
      [-1.0, -1.8],
      [1.0, -1.8],
    ].forEach(([wx, wz]) => {
      const wh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.3, 8),
        new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.95 }),
      );
      wh.rotation.z = Math.PI / 2;
      wh.position.set(wx, 0.42, wz);
      truck.add(wh);
    });
    group.add(truck);

    // Overturned rusted sedan
    const car = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 3.8), sedanMat);
    car.position.set(1.4, 0.65, 4.2);
    car.rotation.set(0.08, -0.58, 0.62);
    car.castShadow = true;
    group.add(car);

    // Scattered supply crates
    [
      [1.9, 0.38, -2.1],
      [-2.1, 0.38, 1.6],
    ].forEach(([cx, cy, cz]) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.76, 0.9), woodMat);
      crate.position.set(cx, cy, cz);
      crate.rotation.y = cx * 0.6;
      crate.castShadow = true;
      group.add(crate);
    });
  } else if (kind === 'watch_ruin') {
    // Half-collapsed concrete/steel watchtower & water tank with blinking red aviation beacon
    const legGeo = new THREE.BoxGeometry(0.32, 6.4, 0.32);
    [
      [-1.4, -1.4],
      [1.4, -1.4],
      [-1.4, 1.4],
      [1.4, 1.4],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx, 3.1, lz);
      leg.rotation.set(lx > 0 ? 0.04 : -0.04, 0, lz > 0 ? 0.04 : -0.04);
      leg.castShadow = true;
      group.add(leg);
    });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 2.8, 10), steelMat);
    tank.position.set(0.15, 7.2, 0.1);
    tank.rotation.z = -0.14;
    tank.castShadow = true;
    group.add(tank);

    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 4.2), concreteMat);
    catwalk.position.set(0, 5.7, 0);
    catwalk.rotation.z = -0.08;
    catwalk.castShadow = true;
    group.add(catwalk);

    const basePad = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 4.8), concreteMat);
    basePad.position.y = 0.18;
    basePad.receiveShadow = true;
    group.add(basePad);

    const redBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.9,
    });
    redBeaconMat.userData.baseOpacity = 0.9;
    const redBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 6, 6),
      redBeaconMat,
    );
    redBeacon.position.set(0.4, 8.85, 0.1);
    redBeacon.userData.isGlow = true;
    group.add(redBeacon);
    const beaconHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.lightHalo,
        color: 0xef4444,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    beaconHalo.position.set(0.4, 8.85, 0.1);
    beaconHalo.scale.set(3.2, 3.2, 1);
    beaconHalo.userData.isGlow = true;
    beaconHalo.userData.baseOpacity = 0.55;
    group.add(beaconHalo);
  } else if (kind === 'station_fortress') {
    // Large Fortified Railway Station with Enclosing Perimeter Fortress Walls!
    // Ground inside compound (-11.5 .. +4.0 around local origin X = -8.5)
    const platform = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.8, 30), concreteMat);
    platform.position.set(-1.5, 0.4, 0);
    platform.receiveShadow = true;
    platform.castShadow = true;
    group.add(platform);

    // Enclosing Perimeter Walls (Back, North, South, and Front Battlement with Gate!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.8, 30), concreteMat);
    backWall.position.set(-8.2, 1.9, 0);
    backWall.castShadow = true;
    group.add(backWall);

    [-14.6, 14.6].forEach((wz) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.6, 1.1), concreteMat);
      sideWall.position.set(-1.5, 1.8, wz);
      sideWall.castShadow = true;
      group.add(sideWall);
    });

    // Front perimeter wall facing rails with central boarding gate (-3 .. +3)
    [-8.8, 8.8].forEach((fz) => {
      const frontSeg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.7, 11.4), concreteMat);
      frontSeg.position.set(4.8, 1.35, fz);
      frontSeg.castShadow = true;
      group.add(frontSeg);
    });

    // Steel spikes / barbed top along perimeter walls
    for (let sz = -13; sz <= 13; sz += 2.6) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 4), steelMat);
      spike.position.set(-8.2, 4.1, sz);
      group.add(spike);
    }

    // Main fortified bunker hall inside perimeter
    const hall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.0, 15.5), concreteMat);
    hall.position.set(-3.4, 2.8, 0);
    hall.castShadow = true;
    hall.receiveShadow = true;
    group.add(hall);

    // Armored station canopy extending toward the rails
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.28, 17.5),
      new THREE.MeshStandardMaterial({ map: textures.metroBlue, roughness: 0.72, metalness: 0.45 }),
    );
    canopy.position.set(1.6, 4.25, 0);
    canopy.castShadow = true;
    group.add(canopy);

    for (let pz = -7.5; pz <= 7.5; pz += 3.75) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.5, 8), steelMat);
      col.position.set(3.4, 2.55, pz);
      col.castShadow = true;
      group.add(col);
    }

    // Dual Perimeter Corner Watchtowers with searchlights
    const searchMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.8,
    });
    [-13.5, 13.5].forEach((tz) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(3.0, 6.8, 3.0), concreteMat);
      tower.position.set(4.2, 3.4, tz);
      tower.castShadow = true;
      group.add(tower);

      const towerTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 3.6), steelMat);
      towerTop.position.set(4.2, 7.2, tz);
      group.add(towerTop);

      const searchlight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), searchMat);
      searchlight.position.set(5.8, 7.1, tz);
      group.add(searchlight);

      const towerHalo = makeHeliumHalo(textures, 0xfef08a, 4.2, 0.72);
      towerHalo.position.set(6.05, 7.1, tz);
      towerHalo.userData.isGlow = true;
      group.add(towerHalo);

      const towerBeam = makeVolumetricBeam(textures, 0xfef08a, 0.32, 3.2, 10.5, 0.18);
      towerBeam.position.set(6.0, 7.1, tz);
      towerBeam.rotation.z = 0.52;
      towerBeam.userData.isGlow = true;
      group.add(towerBeam);
    });

    // Sandbag battlements & warm glowing barrel braziers flanking boarding gate
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.85, metalness: 0.4 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff7b29 });
    [-3.4, 3.4].forEach((bz) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.0, 1.8), sandbagMat);
      wall.position.set(4.8, 1.3, bz);
      wall.castShadow = true;
      group.add(wall);

      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.92, 8), barrelMat);
      brazier.position.set(5.45, 0.92, bz * 0.72);
      brazier.castShadow = true;
      group.add(brazier);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 6), emberMat);
      fire.position.set(5.45, 1.56, bz * 0.72);
      group.add(fire);
      const fHalo = makeHeliumHalo(textures, 0xf97316, 2.4, 0.58);
      fHalo.position.set(5.45, 1.62, bz * 0.72);
      fHalo.userData.isGlow = true;
      group.add(fHalo);
    });

    // Warm station lanterns along canopy
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.6,
    });
    [-5.5, 0, 5.5].forEach((lz) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.35), lampMat);
      lamp.position.set(3.1, 4.0, lz);
      group.add(lamp);

      const lampHalo = makeHeliumHalo(textures, 0xf59e0b, 2.6, 0.55);
      lampHalo.position.set(3.1, 3.9, lz);
      lampHalo.userData.isGlow = true;
      group.add(lampHalo);
    });

    // Supply crates inside fort courtyard
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), woodMat);
    crate1.position.set(0.8, 1.35, -5.5);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 1.8), woodMat);
    crate2.position.set(0.9, 1.3, 5.5);
    group.add(crate1, crate2);

    // Red survivor emblem banner on station roof
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 1.4, 3.2),
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.45,
      }),
    );
    banner.position.set(1.2, 5.0, 0);
    group.add(banner);
  } else {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), steelMat);
    mast.position.y = 3.1;
    mast.castShadow = true;
    group.add(mast);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.22), steelMat);
    arm.position.set(1.1, 5.6, 0);
    group.add(arm);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 1.5,
      }),
    );
    lamp.position.set(2.2, 5.3, 0);
    group.add(lamp);
  }

  return group;
}

export function buildEnemyFortificationMesh(textures: ProceduralTextureSet): {
  group: THREE.Group;
  intactGroup: THREE.Group;
  ruinsGroup: THREE.Group;
  turretHead: THREE.Group;
} {
  const group = new THREE.Group();
  const intactGroup = new THREE.Group();
  const ruinsGroup = new THREE.Group();
  ruinsGroup.visible = false;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x4b4a46,
    roughness: 0.94,
    metalness: 0.08,
  });
  const bunkerArmorMat = new THREE.MeshStandardMaterial({
    map: textures.crimsonArmor,
    color: 0x6b2824,
    metalness: 0.65,
    roughness: 0.48,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0x9c8b68,
    roughness: 0.95,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    map: textures.weatheredSteel,
    color: 0x2c3038,
    metalness: 0.82,
    roughness: 0.35,
  });

  // Ground foundation pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.28, 8.6), concreteMat);
  pad.position.y = 0.14;
  pad.receiveShadow = true;
  group.add(pad);

  // Intact hexagonal concrete pillbox bunker
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.65, 2.25, 6), concreteMat);
  base.position.y = 1.25;
  base.castShadow = true;
  base.receiveShadow = true;
  intactGroup.add(base);

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 0.42, 6), darkSteelMat);
  roof.position.y = 2.48;
  roof.castShadow = true;
  intactGroup.add(roof);

  // Glowing crimson gun-slit embrasures
  const slitMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xdc2626,
    emissiveIntensity: 2.2,
  });
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.18), slitMat);
    slit.position.set(Math.sin(ang) * 3.15, 1.75, Math.cos(ang) * 3.15);
    slit.rotation.y = ang;
    intactGroup.add(slit);
  }

  // Sandbag perimeter walls + spiky palisade stakes
  for (let s = -3.2; s <= 3.2; s += 1.6) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.9, 0.72), sandbagMat);
    sb.position.set(s, 0.65, 3.9);
    sb.castShadow = true;
    intactGroup.add(sb);

    const stake = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.2, 5), darkSteelMat);
    stake.position.set(s, 0.75, -3.9);
    intactGroup.add(stake);
  }

  // Rotating roof heavy autocannon turret
  const turretHead = new THREE.Group();
  turretHead.name = 'fortTurret';
  turretHead.position.set(0, 2.95, 0);

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.75, 8), bunkerArmorMat);
  cupola.castShadow = true;
  turretHead.add(cupola);

  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.4, 8), darkSteelMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, 0.08, 1.25);
  gun.castShadow = true;
  turretHead.add(gun);

  const flare = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 3.4,
    }),
  );
  flare.position.set(0, 0.68, 0);
  turretHead.add(flare);

  const flareHalo = makeHeliumHalo(textures, 0xef4444, 3.6, 0.72);
  flareHalo.position.set(0, 0.72, 0);
  flareHalo.userData.isGlow = true;
  turretHead.add(flareHalo);

  intactGroup.add(turretHead);
  group.add(intactGroup);

  // Shattered Concrete Ruins (revealed when blasted by 150mm Howitzer!)
  const crater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 3.4, 0.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.98 }),
  );
  crater.position.y = 0.25;
  ruinsGroup.add(crater);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.75 + (i % 2) * 0.35, 0),
      concreteMat,
    );
    chunk.position.set(Math.cos(a) * 2.1, 0.65, Math.sin(a) * 2.1);
    chunk.rotation.set(i * 0.6, a, i * 0.4);
    chunk.scale.set(1.2, 0.75, 1.0);
    chunk.castShadow = true;
    ruinsGroup.add(chunk);

    const rebar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 0.1), darkSteelMat);
    rebar.position.set(Math.cos(a) * 1.4, 0.85, Math.sin(a) * 1.4);
    rebar.rotation.set(0.45 * (i % 2 === 0 ? 1 : -1), a, 0.35);
    ruinsGroup.add(rebar);
  }
  group.add(ruinsGroup);

  return { group, intactGroup, ruinsGroup, turretHead };
}

export interface GroundVehicleMesh {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  turret?: THREE.Group;
  headlight?: THREE.SpotLight;
  headlightTarget?: THREE.Object3D;
  bodyGroup?: THREE.Group;
  antenna?: THREE.Object3D;
  barrelGroup?: THREE.Object3D;
}

export function buildGroundVehicleMesh(
  kind: VehicleKind,
  textures: ProceduralTextureSet,
): GroundVehicleMesh {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const wheels: THREE.Object3D[] = [];

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.92, metalness: 0.08 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x47505c,
    roughness: 0.52,
    metalness: 0.76,
    bumpMap: textures.weatheredSteelBump,
    bumpScale: 0.03,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    opacity: 0.44,
    transparent: true,
    roughness: 0.12,
    metalness: 0.35,
  });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  if (kind === 'civ_bike') {
    // === SCAVENGER OFF-ROAD MOTORCYCLE (leanable chassis!) ===
    const paintMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.44, metalness: 0.42 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.92 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 1.48), steelMat);
    frame.position.set(0, 0.62, 0);
    frame.castShadow = true;
    bodyGroup.add(frame);

    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.46), steelMat);
    engineBlock.position.set(0, 0.5, 0.08);
    bodyGroup.add(engineBlock);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.64), paintMat);
    tank.position.set(0, 0.89, 0.18);
    tank.castShadow = true;
    bodyGroup.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.62), leatherMat);
    seat.position.set(0, 0.84, -0.36);
    bodyGroup.add(seat);

    // Angled front fork tubes & handlebars with grips
    [-0.12, 0.12].forEach((fx) => {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), steelMat);
      fork.position.set(fx, 0.72, 0.62);
      fork.rotation.x = -0.32;
      bodyGroup.add(fork);
    });
    const handlebars = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), steelMat);
    handlebars.position.set(0, 1.09, 0.5);
    bodyGroup.add(handlebars);

    // Swept exhaust pipe
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.92, 6), steelMat);
    exhaust.rotation.x = Math.PI / 2 - 0.12;
    exhaust.position.set(0.22, 0.48, -0.34);
    bodyGroup.add(exhaust);

    // Headlight bezel & red tail light
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 8), steelMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, 0.92, 0.74);
    bodyGroup.add(bezel);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), lightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.92, 0.79);
    bodyGroup.add(lamp);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), tailLightMat);
    tail.position.set(0, 0.82, -0.82);
    bodyGroup.add(tail);

    // Saddlebags
    [-0.27, 0.27].forEach((sx) => {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.44), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 }));
      bag.position.set(sx, 0.62, -0.45);
      bag.castShadow = true;
      bodyGroup.add(bag);
    });

    // Two knobby wheels
    [-0.74, 0.74].forEach((wz) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.34, wz);
      w.castShadow = true;
      group.add(w);
      wheels.push(w);
    });

    return { group, bodyGroup, wheels };
  }

  if (kind === 'civ_car') {
    // === 4x4 SCAVENGER SCOUT CAR (roll cage, jerry can, bull-bar, suspension lean) ===
    const bodyMat = new THREE.MeshStandardMaterial({
      map: textures.weatheredSteel,
      bumpMap: textures.weatheredSteelBump,
      bumpScale: 0.035,
      roughnessMap: textures.weatheredSteelRoughness,
      color: 0xc2a878,
      roughness: 0.72,
      metalness: 0.35,
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 3.65), bodyMat);
    chassis.position.set(0, 0.72, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyGroup.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.68, 2.05), bodyMat);
    cabin.position.set(0, 1.32, -0.35);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.46, 0.08), glassMat);
    windshield.position.set(0, 1.3, 0.68);
    windshield.rotation.x = -0.22;
    bodyGroup.add(windshield);

    // Exterior roll-cage pillars
    [-0.78, 0.78].forEach((px) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 6), steelMat);
      bar.position.set(px, 1.34, 0.68);
      bar.rotation.x = -0.22;
      bodyGroup.add(bar);
    });

    // Heavy front bull-bar with tow hooks & rear bumper
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 0.16), steelMat);
    bullBar.position.set(0, 0.66, 1.88);
    bullBar.castShadow = true;
    bodyGroup.add(bullBar);
    [-0.58, 0.58].forEach((hx) => {
      const barUp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.12), steelMat);
      barUp.position.set(hx, 0.88, 1.9);
      bodyGroup.add(barUp);
    });

    // Roof cargo rack, red jerry can & yellow beacon
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 1.48), steelMat);
    rack.position.set(0, 1.72, -0.4);
    bodyGroup.add(rack);
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.28, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.78 }),
    );
    pack.position.set(-0.28, 1.88, -0.45);
    pack.castShadow = true;
    bodyGroup.add(pack);
    const jerry = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.42, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65, metalness: 0.2 }),
    );
    jerry.position.set(0.95, 0.96, -1.45);
    bodyGroup.add(jerry);
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.22), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    beacon.position.set(0, 1.76, 0.45);
    bodyGroup.add(beacon);

    // Headlights & red rear brake lights
    [-0.62, 0.62].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.08), lightMat);
      hl.position.set(lx, 0.78, 1.84);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), tailLightMat);
      tl.position.set(lx, 0.78, -1.84);
      bodyGroup.add(tl);
    });

    // Spare wheel mounted on rear
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 0.92, -1.9);
    bodyGroup.add(spare);

    // 4 rugged tires with steel rims
    [
      [-0.95, 1.15],
      [0.95, 1.15],
      [-0.95, -1.15],
      [0.95, -1.15],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 12), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.4, wz);
      w.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8), steelMat);
      rim.rotation.z = Math.PI / 2;
      w.add(rim);
      group.add(w);
      wheels.push(w);
    });

    return { group, bodyGroup, wheels };
  }

  // === MILITARY ARMORED LIGHT TANK (skirts, basket, whip antenna, recoiling 75mm) ===
  const oliveMat = new THREE.MeshStandardMaterial({
    map: textures.auroraGreen,
    bumpMap: textures.weatheredSteelBump,
    bumpScale: 0.04,
    roughnessMap: textures.weatheredSteelRoughness,
    color: 0x4f5f3c,
    roughness: 0.78,
    metalness: 0.44,
  });
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.92, metalness: 0.52 });

  // Wide heavy armored tracks + road-wheel bogies + protective side skirts
  [-1.12, 1.12].forEach((tx) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.76, 4.35), treadMat);
    track.position.set(tx, 0.4, 0);
    track.castShadow = true;
    track.receiveShadow = true;
    group.add(track);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 4.15), oliveMat);
    skirt.position.set(tx + (tx > 0 ? 0.34 : -0.34), 0.76, 0);
    skirt.castShadow = true;
    group.add(skirt);
    [-1.4, -0.5, 0.5, 1.4].forEach((wz) => {
      const bogie = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.66, 10), steelMat);
      bogie.rotation.z = Math.PI / 2;
      bogie.position.set(tx, 0.3, wz);
      group.add(bogie);
      wheels.push(bogie);
    });
  });

  // Sloped armored hull & tow shackles
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 3.95), oliveMat);
  hull.position.set(0, 0.86, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.5, 1.18), oliveMat);
  glacis.rotation.x = 0.45;
  glacis.position.set(0, 0.74, 2.02);
  glacis.castShadow = true;
  bodyGroup.add(glacis);

  [-0.7, 0.7].forEach((sx) => {
    const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.28), steelMat);
    shackle.position.set(sx, 0.62, 2.48);
    bodyGroup.add(shackle);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), tailLightMat);
    tail.position.set(sx, 1.0, -2.0);
    bodyGroup.add(tail);
  });

  // Rear exhaust grilles & lamp
  const exhaust = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.2, 0.85), treadMat);
  exhaust.position.set(0, 1.24, -1.3);
  bodyGroup.add(exhaust);

  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), lightMat);
  lamp.position.set(-0.68, 1.04, 1.98);
  bodyGroup.add(lamp);

  // Rotating turret + stowage basket + swaying whip antenna + recoiling 75mm cannon
  const turret = new THREE.Group();
  turret.position.set(0, 1.24, 0.15);
  const turBody = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.66, 1.88), oliveMat);
  turBody.position.set(0, 0.33, -0.05);
  turBody.castShadow = true;
  turret.add(turBody);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.48), steelMat);
  basket.position.set(0, 0.32, -1.18);
  turret.add(basket);

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.24, 10), steelMat);
  cupola.position.set(-0.32, 0.72, -0.2);
  turret.add(cupola);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 1.75, 4), steelMat);
  antenna.position.set(0.68, 1.4, -0.82);
  turret.add(antenna);

  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(0, 0.36, 0.75);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 3.1, 8), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 1.2);
  barrel.castShadow = true;
  barrelGroup.add(barrel);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.32, 8), treadMat);
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0, 2.72);
  barrelGroup.add(brake);

  turret.add(barrelGroup);
  bodyGroup.add(turret);
  return { group, bodyGroup, wheels, turret, antenna, barrelGroup };
}

export function buildDerelictRailcarMesh(
  carType: CarType,
  textures: ProceduralTextureSet,
): THREE.Group {
  const wrap = new THREE.Group();
  const car = buildTrainCar(0, textures, carType);
  car.group.rotation.z = 0.18;
  car.group.rotation.y = 0.12;
  car.group.position.y = -0.18;
  wrap.add(car.group);

  // Amber salvage flare beacon on top so player spots heavy salvage targets clearly
  const flarePole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 1.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x3f3f46 }),
  );
  flarePole.position.set(-1.5, 2.2, 0);
  wrap.add(flarePole);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  );
  beacon.position.set(-1.5, 3.0, 0);
  wrap.add(beacon);

  return wrap;
}

export function buildMilitaryBaseMesh(textures: ProceduralTextureSet): {
  group: THREE.Group;
  turretHead: THREE.Group;
  radarDish: THREE.Object3D;
} {
  const group = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92, metalness: 0.1 });
  const oliveMat = new THREE.MeshStandardMaterial({
    map: textures.auroraGreen,
    bumpMap: textures.weatheredSteelBump,
    bumpScale: 0.04,
    color: 0x4b5a3d,
    roughness: 0.8,
    metalness: 0.25,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x292c31, roughness: 0.72, metalness: 0.65 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0x9c8b6d, roughness: 0.95 });

  // Cracked concrete apron pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.14, 22), concMat);
  pad.position.y = 0.05;
  pad.receiveShadow = true;
  group.add(pad);

  // Leading cracked asphalt road connecting base entrance back toward the railway corridor!
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltRoad,
    roughness: 0.94,
  });
  const accessRoad = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 34), roadMat);
  accessRoad.rotation.x = -Math.PI / 2;
  accessRoad.rotation.z = Math.PI / 2;
  accessRoad.position.set(27.5, 0.03, 0);
  accessRoad.receiveShadow = true;
  group.add(accessRoad);

  // Painted Helipad 'H' markings inside yard
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.0, 20),
    new THREE.MeshBasicMaterial({ color: 0xeab308, side: THREE.DoubleSide }),
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(4.5, 0.13, -1.2);
  group.add(padRing);
  const hMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const hL = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.8), hMat);
  hL.rotation.x = -Math.PI / 2;
  hL.position.set(3.55, 0.135, -1.2);
  const hR = hL.clone();
  hR.position.x = 5.45;
  const hBar = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.45), hMat);
  hBar.rotation.x = -Math.PI / 2;
  hBar.position.set(4.5, 0.135, -1.2);
  group.add(hL, hR, hBar);

  // Compound perimeter walls with open entry gap facing the tracks (+X or -X handled by rotation)
  [
    { x: 0, z: -10.5, w: 21, d: 0.9 },
    { x: 0, z: 10.5, w: 21, d: 0.9 },
    { x: -10.5, z: 0, w: 0.9, d: 21 },
    { x: 10.5, z: -6.5, w: 0.9, d: 8 },
    { x: 10.5, z: 6.5, w: 0.9, d: 8 },
  ].forEach((w) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w.w, 2.2, w.d), sandMat);
    wall.position.set(w.x, 1.1, w.z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  });

  // Coiled barbed-wire topping along perimeter
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x33373d, roughness: 0.5, metalness: 0.85 });
  for (let i = -8; i <= 8; i += 2.6) {
    const coilN = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 4, 8), wireMat);
    coilN.position.set(i, 2.45, -10.5);
    const coilS = coilN.clone();
    coilS.position.z = 10.5;
    group.add(coilN, coilS);
  }

  // Concrete dragon's-teeth tank traps flanking the base gate
  [-4.2, -2.9, 2.9, 4.2].forEach((dz) => {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.35, 4), concMat);
    tooth.position.set(12.4, 0.65, dz);
    tooth.rotation.y = Math.PI / 4;
    tooth.castShadow = true;
    group.add(tooth);
  });

  // Main reinforced command bunker
  const bunker = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 8.6), oliveMat);
  bunker.position.set(-4.2, 1.8, -3.5);
  bunker.castShadow = true;
  bunker.receiveShadow = true;
  group.add(bunker);

  // Glowing amber slit windows on bunker front
  const slitMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  [-1.8, 0.4].forEach((sz) => {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 1.4), slitMat);
    slit.position.set(-0.58, 2.55, -3.5 + sz);
    group.add(slit);
  });

  // Radar mast & ANIMATED spinning dish mount on bunker roof
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 4.2, 6), darkMat);
  mast.position.set(-5.2, 5.4, -4.5);
  group.add(mast);
  const radarDish = new THREE.Group();
  radarDish.position.set(-5.2, 7.2, -4.5);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.22), darkMat);
  radarDish.add(dish);
  const feed = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.85), slitMat);
  feed.position.set(0, 0, 0.48);
  radarDish.add(feed);
  group.add(radarDish);

  // Supply hangar tent
  const tent = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.3, 7.2, 6, 1, false, 0, Math.PI), oliveMat);
  tent.rotation.z = Math.PI / 2;
  tent.rotation.y = Math.PI / 2;
  tent.position.set(-3.2, 0.12, 5.2);
  tent.castShadow = true;
  group.add(tent);

  // Fuel drum clusters & sandbagged sentry nest
  const drumMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65, metalness: 0.45 });
  for (let i = 0; i < 4; i++) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.1, 8), drumMat);
    drum.position.set(4.5 + (i % 2) * 0.9, 0.6, -5.5 + Math.floor(i / 2) * 0.9);
    drum.castShadow = true;
    group.add(drum);
  }

  // Watchtower turret facing entry
  const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 2.6), concMat);
  tower.position.set(5.5, 1.9, 4.8);
  tower.castShadow = true;
  group.add(tower);

  const turretHead = new THREE.Group();
  turretHead.position.set(5.5, 4.1, 4.8);
  const gunBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 1.5), darkMat);
  gunBox.castShadow = true;
  turretHead.add(gunBox);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 8), darkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 1.4);
  turretHead.add(barrel);
  group.add(turretHead);

  // Red military beacon strobe
  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  strobe.position.set(-5.2, 8.0, -4.5);
  group.add(strobe);

  return { group, turretHead, radarDish };
}

export function buildServiceStopMesh(
  kind: 'water_tower' | 'fuel_crane' | 'maintenance_pit',
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.72, metalness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: 0x8b6239, roughness: 0.9 });
  const concMat = new THREE.MeshStandardMaterial({ color: 0x64605a, roughness: 0.94 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.62, metalness: 0.25 });

  // Ground pad alongside the main track (-X side faces tracks at +X)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 10.5), concMat);
  pad.position.set(0, 0.05, 0);
  pad.receiveShadow = true;
  group.add(pad);

  if (kind === 'water_tower') {
    // Classic railway timber trestle & banded cedar water tank
    for (const lx of [-1.2, 1.2]) {
      for (const lz of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.2, 0.28), woodMat);
        leg.position.set(lx, 2.1, lz);
        leg.castShadow = true;
        group.add(leg);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.26, 3.4), woodMat);
    deck.position.set(0, 4.2, 0);
    deck.castShadow = true;
    group.add(deck);

    const tankMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: 0x6b7280, roughness: 0.85 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 3.2, 14), tankMat);
    tank.position.set(0, 5.9, 0);
    tank.castShadow = true;
    group.add(tank);

    // Steel tension bands
    for (const by of [4.8, 5.6, 6.4, 7.1]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.77, 0.05, 6, 18), steelMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = by;
      group.add(band);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.35, 14), steelMat);
    roof.position.set(0, 8.15, 0);
    roof.castShadow = true;
    group.add(roof);

    // Swinging water spout facing track (+X)
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.2, 8), steelMat);
    spout.rotation.z = -Math.PI / 2.35;
    spout.position.set(2.35, 4.2, 0);
    spout.castShadow = true;
    group.add(spout);

    // Blue water service beacon lamp
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    beacon.position.set(1.8, 8.6, 0);
    group.add(beacon);
  } else if (kind === 'fuel_crane') {
    // Coaling gantry / fuel stand & diesel tank
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 4.8, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.65, metalness: 0.5 }),
    );
    tank.rotation.x = Math.PI / 2;
    tank.position.set(-0.6, 2.0, 0);
    tank.castShadow = true;
    group.add(tank);

    for (const lz of [-1.6, 1.6]) {
      const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 0.35), steelMat);
      cradle.position.set(-0.6, 0.58, lz);
      group.add(cradle);
    }

    const hazard = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.28, 5.0), yellowMat);
    hazard.position.set(-0.6, 2.0, 0);
    group.add(hazard);

    // Overhead swing boom / chute facing track (+X)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.6, 8), steelMat);
    post.position.set(1.3, 2.3, 0);
    post.castShadow = true;
    group.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.26, 0.34), yellowMat);
    arm.position.set(2.5, 4.2, 0);
    arm.castShadow = true;
    group.add(arm);

    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.0, 8), steelMat);
    hose.position.set(3.6, 3.2, 0);
    group.add(hose);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    );
    beacon.position.set(1.3, 4.85, 0);
    group.add(beacon);
  } else {
    // Trackside Maintenance & Inspection Pit gantry
    const shed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 5.4), steelMat);
    shed.position.set(-0.9, 1.35, 0);
    shed.castShadow = true;
    shed.receiveShadow = true;
    group.add(shed);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 6.0), yellowMat);
    awning.position.set(1.2, 2.7, 0);
    awning.rotation.z = -0.18;
    awning.castShadow = true;
    group.add(awning);

    // Toolboxes & spare wheelset
    const spareWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.18, 12), steelMat);
    spareWheel.rotation.z = Math.PI / 2;
    spareWheel.position.set(1.35, 0.62, -1.6);
    spareWheel.castShadow = true;
    group.add(spareWheel);

    const spareAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 8), steelMat);
    spareAxle.rotation.z = Math.PI / 2;
    spareAxle.position.set(1.35, 0.62, -1.6);
    group.add(spareAxle);

    const oilDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 1.05, 10),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65, metalness: 0.35 }),
    );
    oilDrum.position.set(1.4, 0.58, 1.7);
    oilDrum.castShadow = true;
    group.add(oilDrum);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    );
    beacon.position.set(0.5, 3.05, 0);
    group.add(beacon);
  }

  // Painted yellow/black stop stripe beside track
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 9.8), yellowMat);
  stripe.position.set(2.55, 0.12, 0);
  group.add(stripe);

  return group;
}

export function buildTrackSwitchMesh(): THREE.Group {
  const group = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.5, metalness: 0.78 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.95 });

  // Diverging spur rails curving cleanly out from the main line (+X toward parallel siding)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const xOff = t * 6.7;
    const zOff = (i - 2.5) * 2.5;
    const tie = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.28), tieMat);
    tie.position.set(xOff * 0.85, 0.04, zOff);
    tie.rotation.y = -0.34;
    group.add(tie);
  }
  for (const gaugeOff of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 15.2), railMat);
    rail.position.set(3.35 + gaugeOff, 0.09, 0);
    rail.rotation.y = -0.45;
    group.add(rail);
  }

  // Mechanical switch stand with target vane
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.45), railMat);
  stand.position.set(-2.35, 0.48, -2.5);
  stand.castShadow = true;
  group.add(stand);

  const vane = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.42, 0.06),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  vane.name = 'switchVane';
  vane.position.set(-2.35, 1.32, -2.5);
  group.add(vane);

  return group;
}



