import * as THREE from 'three';
import { BuildingType, CarType, ObstacleKind, TrainEra } from './types';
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

  // Heavy Chassis Frame & Side Walkways (longest unit on the rails: 13.8m body)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.54, LOCO_LENGTH), darkIron);
  chassis.position.set(0, 0.72, LOCO_Z);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Front & Rear Buffer Beams + Dual Buffers + Center Coupler
  [9.9, -3.9].forEach((bz) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.44, 0.3), crimsonMat);
    beam.position.set(0, 0.74, bz);
    group.add(beam);
    [-1.32, 1.32].forEach((bx) => {
      const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.38, 8), darkIron);
      buf.rotation.x = Math.PI / 2;
      buf.position.set(bx, 0.74, bz + (bz > 0 ? 0.25 : -0.25));
      group.add(buf);
    });
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.48), darkIron);
    coupler.position.set(0, 0.68, bz + (bz > 0 ? 0.3 : -0.3));
    group.add(coupler);
  });

  // 6 Driving/Truck Wheel Pairs along the extended locomotive chassis
  const wheelZ = [-2.5, -0.3, 1.9, 4.1, 6.3, 8.3];
  wheelZ.forEach((wz, idx) => {
    const rad = idx >= 1 && idx <= 4 ? 0.66 : 0.46;
    const wp = makeWheelPair(rad, era !== 'electric');
    wp.position.set(0, rad, wz);
    group.add(wp);
    wheels.push(wp);
  });

  // Side Piston Cylinder Housings & Connecting Rods
  [-1.85, 1.85].forEach((sideX) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.55, 10), darkIron);
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(sideX, 0.85, 7.4);
    cyl.castShadow = true;
    group.add(cyl);

    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 6.8), brassMat);
    rod.position.set(sideX, 0.66, LOCO_Z);
    group.add(rod);
    rods.push(rod);

    // Side access ladder near cab
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.55), brassMat);
    ladder.position.set(sideX + (sideX > 0 ? 0.18 : -0.18), 0.75, -1.9);
    group.add(ladder);
  });

  let smokeOrigin = new THREE.Vector3(0, 4.75, 8.1);

  if (era === 'steam') {
    // === ERA 1: METRO EXODUS AURORA CLASSIC STEAM (Extended Boiler) ===
    const boiler = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.42, 8.2, 14),
      greenHull,
    );
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 2.3, 4.75);
    boiler.castShadow = true;
    group.add(boiler);

    [1.1, 2.8, 4.5, 6.2, 7.9, 8.6].forEach((bz) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.46, 0.12, 14), darkIron);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 2.3, bz);
      group.add(band);
    });

    // Side running-board walkways + boiler handrails
    [-1.78, 1.78].forEach((sx) => {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 8.4), darkIron);
      walk.position.set(sx, 1.28, 4.75);
      group.add(walk);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 8.0, 6), brassMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx * 0.88, 2.62, 4.75);
      group.add(rail);
    });

    // 2. Smokebox Door + Iconic Red Star Emblem
    const smokeFace = new THREE.Mesh(
      new THREE.CylinderGeometry(1.44, 1.44, 0.35, 14),
      darkIron,
    );
    smokeFace.rotation.x = Math.PI / 2;
    smokeFace.position.set(0, 2.3, 8.95);
    group.add(smokeFace);

    const star = makeRedStarMesh();
    star.position.set(0, 2.3, 9.14);
    group.add(star);

    // 3. Vertical-Bar Steel Cowcatcher + Front Step Deck
    const cowBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 1.3), darkIron);
    cowBase.position.set(0, 0.55, 9.95);
    group.add(cowBase);
    for (let bx = -1.45; bx <= 1.5; bx += 0.48) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.35), darkIron);
      bar.rotation.x = 0.45;
      bar.position.set(bx, 0.72, 10.05);
      group.add(bar);
    }

    // 4. Side-Mounted Fuel/Water Barrels & Wooden Crates
    [-1.62, 1.62].forEach((sx, sIdx) => {
      const drum1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 1.15, 8),
        sIdx === 0 ? greenHull : blueTarpMat,
      );
      drum1.rotation.x = Math.PI / 2;
      drum1.position.set(sx, 2.4, 5.9);
      group.add(drum1);

      const drum2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 1.15, 8),
        blueTarpMat,
      );
      drum2.rotation.x = Math.PI / 2;
      drum2.position.set(sx, 1.72, 5.9);
      group.add(drum2);

      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 1.5), woodMat);
      crate.position.set(sx, 2.08, 3.2);
      crate.castShadow = true;
      group.add(crate);
    });

    // 5. Smokestack, Sand Dome, Steam Dome & Brass Safety Whistle
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.3, 1.48, 10), darkIron);
    stack.position.set(0, 3.98, 8.1);
    stack.castShadow = true;
    group.add(stack);
    const stackRim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 6, 12), brassMat);
    stackRim.rotation.x = Math.PI / 2;
    stackRim.position.set(0, 4.72, 8.1);
    group.add(stackRim);
    const sandDome = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.74, 10), darkIron);
    sandDome.position.set(0, 3.74, 5.5);
    group.add(sandDome);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.76, 10), greenHull);
    dome.position.set(0, 3.75, 3.0);
    group.add(dome);
    const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.45, 8), brassMat);
    whistle.position.set(0.42, 3.78, 1.2);
    group.add(whistle);

    // 6. Cab with Windows, Glowing Interior, Blue Tarp Roof & Rear Coal Bunker
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.5, 3.4), crimsonMat);
    cab.position.set(0, 2.22, -1.35);
    cab.castShadow = true;
    group.add(cab);
    [-1.97, 1.97].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 1.45), cabGlowMat);
      win.position.set(wx, 2.68, -1.35);
      group.add(win);
    });
    const coalBunker = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.88, 1.35), darkIron);
    coalBunker.position.set(0, 1.4, -3.4);
    group.add(coalBunker);

    const tarpRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 0.9, 4), blueTarpMat);
    tarpRoof.rotation.y = Math.PI / 4;
    tarpRoof.scale.set(1.18, 1, 1.1);
    tarpRoof.position.set(0, 3.85, -1.35);
    tarpRoof.castShadow = true;
    group.add(tarpRoof);

    // Firebox & Headlamp + Helium Halos + Volumetric Headlight Beam
    const fireMat = new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xff4500,
      emissiveIntensity: 2.6,
    });
    emissiveParts.push(fireMat);
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 0.35), fireMat);
    firebox.position.set(0, 1.42, 0.42);
    group.add(firebox);
    const fireHalo = makeHeliumHalo(textures, 0xff7b29, 3.2, 0.5);
    fireHalo.position.set(0, 1.45, 0.25);
    group.add(fireHalo);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.4,
    });
    emissiveParts.push(lampMat);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.4), lampMat);
    lamp.position.set(0, 3.85, 8.85);
    group.add(lamp);

    const lampHalo = makeHeliumHalo(textures, 0xffcf70, 3.8, 0.78);
    lampHalo.position.set(0, 3.85, 9.1);
    lampHalo.userData.baseOpacity = 0.78;
    group.add(lampHalo);
    headlightBeamMats.push(lampHalo.material);

    const beam = makeVolumetricBeam(textures, 0xffc966, 0.3, 4.8, 28, 0.24);
    beam.rotation.x = -Math.PI / 2 - 0.1;
    beam.position.set(0, 3.82, 9.05);
    beam.userData.baseOpacity = 0.24;
    group.add(beam);
    headlightBeamMats.push(beam.material as THREE.Material);

    smokeOrigin = new THREE.Vector3(0, 4.78, 8.1);
  } else if (era === 'diesel') {
    // === ERA 2: METRO EXODUS HEAVY ARMORED AURORA (Extended Diesel) ===
    const plowShape = new THREE.Shape();
    plowShape.moveTo(0, 0);
    plowShape.lineTo(2.4, 0);
    plowShape.lineTo(1.75, 2.55);
    plowShape.lineTo(0.2, 2.55);
    plowShape.closePath();
    const plowGeo = new THREE.ExtrudeGeometry(plowShape, { depth: 4.3, bevelEnabled: false });
    plowGeo.translate(-1.2, 0, -2.15);
    const plowMesh = new THREE.Mesh(plowGeo, crimsonMat);
    plowMesh.rotation.y = -Math.PI / 2;
    plowMesh.position.set(0, 0.35, 9.55);
    plowMesh.castShadow = true;
    group.add(plowMesh);

    [-1.25, 0, 1.25].forEach((rx) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.35), darkIron);
      rib.rotation.x = -0.35;
      rib.position.set(rx, 1.45, 10.1);
      group.add(rib);
    });

    // 2. Crimson Side Armor Shields + Hanging Rubber Tires + Armored Louvers
    [-2.05, 2.05].forEach((sx) => {
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.4, 8.8), crimsonMat);
      shield.position.set(sx, 2.08, 3.4);
      shield.castShadow = true;
      group.add(shield);

      for (let gz = 0.2; gz <= 6.8; gz += 1.1) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.45), darkIron);
        louver.position.set(sx, 2.58, gz);
        group.add(louver);
      }

      [1.2, 3.4, 5.6].forEach((tz) => {
        const tire = makeHangingTire(darkIron);
        tire.position.set(sx + (sx > 0 ? 0.16 : -0.16), 1.85, tz);
        group.add(tire);
      });
    });

    // 3. Armored Diesel Engine Core + Roof Cooling Fans
    const hood = new THREE.Mesh(new THREE.BoxGeometry(3.55, 2.3, 8.4), darkIron);
    hood.position.set(0, 2.18, 3.8);
    hood.castShadow = true;
    group.add(hood);

    [2.0, 4.0, 6.0].forEach((fz) => {
      const fanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.68, 0.18, 10), brassMat);
      fanRing.position.set(0, 3.36, fz);
      group.add(fanRing);
    });

    // 4. Front-Mounted Heavy Salvage Crane Boom + Hydraulic Piston + Hook
    const craneBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 1.3), darkIron);
    craneBase.position.set(0, 3.48, 6.6);
    group.add(craneBase);
    const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.55, 4.8), crimsonMat);
    craneBoom.rotation.x = -0.12;
    craneBoom.position.set(0, 3.92, 8.8);
    craneBoom.castShadow = true;
    group.add(craneBoom);
    const hydro = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 8), brassMat);
    hydro.rotation.x = 0.75;
    hydro.position.set(0, 3.48, 7.8);
    group.add(hydro);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.25, 6), darkIron);
    cable.position.set(0, 3.18, 11.0);
    group.add(cable);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 8, Math.PI * 1.3), darkIron);
    hook.position.set(0, 2.48, 11.0);
    group.add(hook);

    // 5. Elevated Armored Cab + Illuminated Slit Windows + Roof Tarped Cargo
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.95, 2.7, 3.5), darkIron);
    cab.position.set(0, 2.32, -1.7);
    cab.castShadow = true;
    group.add(cab);
    [-1.99, 1.99].forEach((wx) => {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.65), cabGlowMat);
      slit.position.set(wx, 2.98, -1.7);
      group.add(slit);
    });
    const roofPack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.75, 2.6), woodMat);
    roofPack.position.set(0, 4.0, -1.7);
    group.add(roofPack);

    // Twin Diesel Exhausts & Floodlights
    [-0.82, 0.82].forEach((sx) => {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 1.15, 8), darkIron);
      ex.position.set(sx, 3.72, 0.9);
      group.add(ex);
    });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 3.6,
    });
    emissiveParts.push(lampMat);
    [-1.15, 1.15].forEach((lx) => {
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.32, 0.2), lampMat);
      bulb.position.set(lx, 3.18, 8.2);
      group.add(bulb);

      const halo = makeHeliumHalo(textures, 0xfef08a, 3.4, 0.75);
      halo.position.set(lx, 3.18, 8.42);
      halo.userData.baseOpacity = 0.75;
      group.add(halo);
      headlightBeamMats.push(halo.material);

      const beam = makeVolumetricBeam(textures, 0xfde68a, 0.26, 3.9, 28, 0.2);
      beam.rotation.x = -Math.PI / 2 - 0.09;
      beam.position.set(lx, 3.15, 8.35);
      beam.userData.baseOpacity = 0.2;
      group.add(beam);
      headlightBeamMats.push(beam.material as THREE.Material);
    });

    smokeOrigin = new THREE.Vector3(0, 4.25, 0.9);
  } else {
    // === ERA 3: AURORA MAG-RAIL APEX (Extended Electric) ===
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    });
    emissiveParts.push(plasmaMat);

    // Heavy Crimson/Gunmetal Armored Plow
    const plowShape = new THREE.Shape();
    plowShape.moveTo(0, 0);
    plowShape.lineTo(2.4, 0);
    plowShape.lineTo(1.7, 2.5);
    plowShape.lineTo(0.2, 2.5);
    plowShape.closePath();
    const plowGeo = new THREE.ExtrudeGeometry(plowShape, { depth: 4.3, bevelEnabled: false });
    plowGeo.translate(-1.2, 0, -2.15);
    const plowMesh = new THREE.Mesh(plowGeo, crimsonMat);
    plowMesh.rotation.y = -Math.PI / 2;
    plowMesh.position.set(0, 0.35, 9.55);
    plowMesh.castShadow = true;
    group.add(plowMesh);

    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(3.95, 2.55, 10.8), darkIron);
    mainHull.position.set(0, 2.22, 2.5);
    mainHull.castShadow = true;
    group.add(mainHull);

    // Side Radiator Fins + Glowing Cyan Conduits
    [-2.05, 2.05].forEach((sx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 9.4), plasmaMat);
      strip.position.set(sx, 2.22, 2.6);
      group.add(strip);
      for (let fz = -1.8; fz <= 6.8; fz += 0.85) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.14), brassMat);
        fin.position.set(sx, 2.42, fz);
        group.add(fin);
      }
      const tire = makeHangingTire(darkIron);
      tire.position.set(sx + (sx > 0 ? 0.14 : -0.14), 1.45, 4.4);
      group.add(tire);
    });

    // Roof Arc Coils & Articulated Scissor Pantograph
    [-1.2, 1.1, 3.4, 5.7].forEach((cz) => {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.12, 6, 12), plasmaMat);
      coil.rotation.y = Math.PI / 2;
      coil.position.set(0, 3.65, cz);
      group.add(coil);
    });
    const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 1.5), darkIron);
    pantoBase.position.set(0, 3.6, -2.3);
    group.add(pantoBase);
    const pantoArm1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.8), brassMat);
    pantoArm1.rotation.x = 0.35;
    pantoArm1.position.set(0, 4.1, -2.0);
    const pantoArm2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.8), darkIron);
    pantoArm2.rotation.x = -0.35;
    pantoArm2.position.set(0, 4.6, -2.2);
    const collectorShoe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.35), plasmaMat);
    collectorShoe.position.set(0, 4.95, -2.3);
    group.add(pantoArm1, pantoArm2, collectorShoe);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.28, 0.2), plasmaMat);
    lightBar.position.set(0, 3.2, 8.05);
    group.add(lightBar);

    const barHalo = makeHeliumHalo(textures, 0x67e8f9, 4.4, 0.8);
    barHalo.position.set(0, 3.2, 8.25);
    barHalo.userData.baseOpacity = 0.8;
    group.add(barHalo);
    headlightBeamMats.push(barHalo.material);

    const beam = makeVolumetricBeam(textures, 0x38bdf8, 0.55, 5.2, 30, 0.25);
    beam.rotation.x = -Math.PI / 2 - 0.08;
    beam.position.set(0, 3.18, 8.2);
    beam.userData.baseOpacity = 0.25;
    group.add(beam);
    headlightBeamMats.push(beam.material as THREE.Material);

    smokeOrigin = new THREE.Vector3(0, 4.25, 2.5);
  }

  // Heavy Reinforced Steel Cowcatcher / Spiked Ram Upgrade
  if (hasCowcatcher) {
    const ramGroup = new THREE.Group();
    const ramMat = new THREE.MeshStandardMaterial({
      map: textures.crimsonArmor,
      color: 0x991b1b,
      metalness: 0.78,
      roughness: 0.38,
    });
    const wedgeL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.28, 0.34), ramMat);
    wedgeL.position.set(-0.92, 0.85, 10.45);
    wedgeL.rotation.y = 0.42;
    wedgeL.rotation.x = 0.22;
    const wedgeR = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.28, 0.34), ramMat);
    wedgeR.position.set(0.92, 0.85, 10.45);
    wedgeR.rotation.y = -0.42;
    wedgeR.rotation.x = 0.22;
    ramGroup.add(wedgeL, wedgeR);

    for (let sx = -1.35; sx <= 1.4; sx += 0.68) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78, 4), darkIron);
      spike.rotation.x = Math.PI / 2;
      spike.position.set(sx, 0.62, 10.9 - Math.abs(sx) * 0.35);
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

  // Boarding side steps
  [-CAR_WIDTH / 2 - 0.18, CAR_WIDTH / 2 + 0.18].forEach((sx) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 1.5), steelMat);
    step.position.set(sx, 0.45, 0);
    group.add(step);
  });

  // Bogie Trucks
  [-CAR_LENGTH / 2 + 2.1, CAR_LENGTH / 2 - 2.1].forEach((bz) => {
    [-TRACK_GAUGE / 2 - 0.16, TRACK_GAUGE / 2 + 0.16].forEach((bx) => {
      const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 2.4), steelMat);
      bogieFrame.position.set(bx, 0.46, bz);
      group.add(bogieFrame);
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
    | 'station_fortress',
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

    // Sandbag battlements flanking boarding gate
    [-3.4, 3.4].forEach((bz) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.0, 1.8), sandbagMat);
      wall.position.set(4.8, 1.3, bz);
      wall.castShadow = true;
      group.add(wall);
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

