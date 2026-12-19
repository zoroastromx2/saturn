// src/core/HyperionSimulator.js
import * as THREE from 'three';
import { CONSTANTS } from '../math/AstroScale.js';
import { MoonSimulatorBase } from './MoonSimulatorBase.js';

export class HyperionSimulator extends MoonSimulatorBase {
  constructor(scene, saturnSimulator, scaleFactor, assets = {}) {
    super(scene, saturnSimulator, scaleFactor, {
      name: 'Hyperion',
      radiusKm: CONSTANTS.HYPERION.RADIUS,
      orbitSemiMajorKm: CONSTANTS.HYPERION.ORBIT_SEMI_MAJOR,
      orbitPeriod: CONSTANTS.HYPERION.ORBIT_PERIOD,
      eccentricity: CONSTANTS.HYPERION.ECCENTRICITY,
      inclination: CONSTANTS.HYPERION.INCLINATION,
      lan: CONSTANTS.HYPERION.LAN,
      meanAnomalyEpoch: CONSTANTS.HYPERION.MEAN_ANOMALY_EPOCH,
      geometrySegments: 64,
      castsShadow: false
    });

    this.applyHyperionModel(assets?.models?.hyperion);
  }

  applyHyperionModel(source) {
    this.applySurfaceModel(source, {
      useRmsRadius: true,
      applyNormalMap: true,
      colorWrapT: THREE.RepeatWrapping
    });
  }
}
