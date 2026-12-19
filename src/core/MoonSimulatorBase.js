import * as THREE from 'three';
import { toWebGLUnits } from '../math/AstroScale.js';
import { calculateKeplerianPosition } from '../math/KeplerOrbit.js';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import moonVert from '../shaders/moon.vert';
import moonFrag from '../shaders/moon.frag';
import { WHITE_TEXTURE, FLAT_NORMAL_TEXTURE } from './MoonTextures.js';

const DEG_TO_RAD = Math.PI / 180;

function computeSurfaceRmsRadius(geometry) {
  const positions = geometry?.attributes?.position;
  if (!positions || positions.count === 0) return 0;

  let sumSquares = 0;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    sumSquares += x * x + y * y + z * z;
  }
  return Math.sqrt(sumSquares / positions.count);
}

export class MoonSimulatorBase {
  constructor(scene, saturnSimulator, scaleFactor, config) {
    this.radius = toWebGLUnits(config.radiusKm, scaleFactor);
    this.orbitDistance = toWebGLUnits(config.orbitSemiMajorKm, scaleFactor);
    this.orbitPeriod = config.orbitPeriod;
    this.orbitElements = {
      semiMajorAxis: this.orbitDistance,
      periodDays: this.orbitPeriod,
      eccentricity: config.eccentricity ?? 0,
      meanAnomalyEpoch: (config.meanAnomalyEpoch ?? 0) * DEG_TO_RAD
    };

    this.orbitalPivot = new THREE.Object3D();
    this.orbitalPivot.name = `${config.name}OrbitalPivot`;
    this.orbitalPivot.rotation.set(
      (config.inclination ?? 0) * DEG_TO_RAD,
      (config.lan ?? 0) * DEG_TO_RAD,
      0,
      'YXZ'
    );
    scene.add(this.orbitalPivot);

    const segments = config.geometrySegments ?? 96;
    const geometry = new THREE.SphereGeometry(this.radius, segments, segments);
    const material = new THREE.ShaderMaterial({
      vertexShader: moonVert,
      fragmentShader: moonFrag,
      uniforms: {
        uSunDirection: { value: saturnSimulator.sunDirection },
        uSaturnPosition: { value: saturnSimulator.saturnMesh.position },
        uSaturnEqRadius: { value: saturnSimulator.eqRadius },
        uSaturnPolRadius: { value: saturnSimulator.polRadius },
        tColor: { value: config.color || WHITE_TEXTURE },
        tNormal: { value: config.normal || FLAT_NORMAL_TEXTURE },
        tAo: { value: config.ao || WHITE_TEXTURE },
        uAoIntensity: { value: 1.0 },
        uBaseColor: { value: config.baseColor || new THREE.Vector3(1.0, 1.0, 1.0) },
        uAtmosphereStrength: { value: config.atmosphereStrength ?? 0.0 },
        uRimPower: { value: config.rimPower ?? 1.2 }
      },
      extensions: { derivatives: true }
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = config.name;

    const labelElement = document.createElement('div');
    labelElement.className = 'celestial-label';
    labelElement.textContent = config.name;
    this.label = new CSS2DObject(labelElement);
    this.label.position.set(0, this.radius * 1.2, 0);
    this.mesh.add(this.label);

    this.orbitalPivot.add(this.mesh);

    this.shadowIndex = -1;
    this.shadowPosition = null;
    if (config.castsShadow !== false) {
      this.shadowIndex = saturnSimulator.registerShadowMoon(this.radius);
      this.shadowPosition = saturnSimulator.moonShadowPositions[this.shadowIndex];
    }
  }

  update(daysSinceJ2000) {
    const position = calculateKeplerianPosition(this.orbitElements, daysSinceJ2000);
    this.mesh.position.set(position.x, 0.0, position.z);
    this.mesh.updateWorldMatrix(true, false);

    if (this.shadowPosition) {
      this.mesh.getWorldPosition(this.shadowPosition);
    }
  }

  /**
   * Sustituye la esfera procedural por la superficie de un GLB ya normalizada.
   */
  applySurfaceModel(
    source,
    {
      match = () => true,
      lastMatch = false,
      useRmsRadius = false,
      applyNormalMap = false,
      colorWrapT = THREE.ClampToEdgeWrapping,
      resetBaseColor = false
    } = {}
  ) {
    if (!source) return;

    const model = source.clone(true);
    model.updateMatrixWorld(true);

    let surfaceMesh = null;
    model.traverse((child) => {
      if (!child.isMesh || !match(child)) return;
      if (lastMatch || !surfaceMesh) surfaceMesh = child;
    });
    if (!surfaceMesh?.geometry) return;

    const geometry = surfaceMesh.geometry.clone();
    delete geometry.parameters;
    geometry.applyMatrix4(surfaceMesh.matrixWorld);
    geometry.center();

    let sourceRadius;
    if (useRmsRadius) {
      sourceRadius = computeSurfaceRmsRadius(geometry);
    } else {
      geometry.computeBoundingSphere();
      sourceRadius = geometry.boundingSphere?.radius;
    }
    if (!sourceRadius) return;

    const scale = this.radius / sourceRadius;
    geometry.scale(scale, scale, scale);
    geometry.computeBoundingSphere();

    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.mesh.userData.textureFlipY = false;

    const surfaceMaterial = Array.isArray(surfaceMesh.material)
      ? surfaceMesh.material[0]
      : surfaceMesh.material;

    const colorTexture = surfaceMaterial?.map;
    if (colorTexture) {
      colorTexture.colorSpace = THREE.SRGBColorSpace;
      colorTexture.wrapS = THREE.RepeatWrapping;
      colorTexture.wrapT = colorWrapT;
      colorTexture.needsUpdate = true;
      this.mesh.material.uniforms.tColor.value = colorTexture;
      if (resetBaseColor) {
        this.mesh.material.uniforms.uBaseColor.value.set(1.0, 1.0, 1.0);
      }
    }

    if (applyNormalMap) {
      const normalTexture = surfaceMaterial?.normalMap;
      if (normalTexture) {
        normalTexture.colorSpace = THREE.LinearSRGBColorSpace;
        normalTexture.wrapS = THREE.RepeatWrapping;
        normalTexture.wrapT = THREE.RepeatWrapping;
        normalTexture.needsUpdate = true;
        this.mesh.material.uniforms.tNormal.value = normalTexture;
      }
    }

    this.mesh.material.uniforms.tAo.value = WHITE_TEXTURE;
  }

  /**
   * Aplica texturas cargadas después del primer frame (fase 1).
   * No toca geometría ni posición: la luna ya está en escena.
   */
  applyMoonTextures({ color = null, normal = null, ao = null } = {}) {
    const uniforms = this.mesh?.material?.uniforms;
    if (!uniforms) return;

    if (color) {
      color.colorSpace = THREE.SRGBColorSpace;
      color.wrapS = THREE.RepeatWrapping;
      uniforms.tColor.value = color;
    }
    if (normal) {
      normal.colorSpace = THREE.LinearSRGBColorSpace;
      normal.wrapS = THREE.RepeatWrapping;
      uniforms.tNormal.value = normal;
    }
    if (ao) {
      ao.colorSpace = THREE.LinearSRGBColorSpace;
      ao.wrapS = THREE.RepeatWrapping;
      uniforms.tAo.value = ao;
    }
  }
}
