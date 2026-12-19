// src/main.js
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { AssetFetcher } from './core/AssetFetcher.js';
import { SaturnSimulator } from './core/SaturnSimulator.js';
import { TitanSimulator } from './core/TitanSimulator.js';
import { EnceladusSimulator } from './core/EnceladusSimulator.js';
import { MimasSimulator } from './core/MimasSimulator.js';
import { TethysSimulator } from './core/TethysSimulator.js';
import { DioneSimulator } from './core/DioneSimulator.js';
import { RheaSimulator } from './core/RheaSimulator.js';
import { HyperionSimulator } from './core/HyperionSimulator.js';
import { IapetusSimulator } from './core/IapetusSimulator.js';
import { FRingSimulator } from './core/FRingSimulator.js';
import { MinorMoonsSimulator } from './core/MinorMoonsSimulator.js';
import { DiffuseRingsSimulator } from './core/DiffuseRingsSimulator.js';
import { MissionSimulator } from './core/MissionSimulator.js';
import { ComparisonMode } from './core/ComparisonMode.js';
import { CameraController } from './core/CameraController.js';
import { TelemetryController } from './core/TelemetryController.js';
import { StatsController } from './core/StatsController.js';
import { OrbitPathsController } from './core/OrbitPathsController.js';
import { SnapshotExporter } from './core/SnapshotExporter.js';
import { TourController } from './core/TourController.js';
import { FlybyController } from './core/FlybyController.js';
import { SunSimulator } from './core/SunSimulator.js';
import { StarfieldSimulator } from './core/StarfieldSimulator.js';
import { SolarLensFlare } from './core/SolarLensFlare.js';
import { createEnvironmentProbe } from './core/EnvironmentProbe.js';
import { resolveQualityTier } from './core/QualityTier.js';
import { prefersReducedMotion, watchReducedMotion } from './core/ReducedMotion.js';
import {
  loadTimeHistory,
  parseUtcDateString,
  pushTimeHistory,
  saveTimeHistory
} from './core/TimeHistory.js';
import { getLanguage, setLanguage, t } from './core/Localization.js';
import { resolveLocalized } from './core/LocalizedText.js';
import { setRandomSeed } from './core/Random.js';
import { sliderPositionToScale, scaleToSliderPosition, formatTimeScale } from './math/TimeScale.js';
import { VintageOpticsShader } from './shaders/VintageOpticsShader.js';
import './style.css';

let scene, camera, renderer, composer, labelRenderer, controls, cameraController, listener;
let saturnSim, titanSim, enceladusSim, mimasSim;
let tethysSim, dioneSim, rheaSim, hyperionSim, iapetusSim;
let sunSim, starfieldSim, solarLensFlare;
let fRingSim,
  minorMoonsSim,
  diffuseRingsSim,
  missionSim,
  comparisonMode,
  telemetryController,
  statsController,
  orbitPathsController,
  tourController,
  flybyController;
let audioEnabled = false;
let orbitsEnabled = false;
let timeScale = 1.0;
let orbitalTime = 0.0;
let simulationDate = new Date();
let uiCollapsed = false;
let currentTheme = 'dark';
let reducedMotion = prefersReducedMotion();
let opticalSceneSimulators = null;
let instrumentHud = null;
let instrumentMissionName = null;
let instrumentName = null;
let instrumentDistance = null;
let instrumentVelocity = null;
let instrumentLensReadout = null;
let instrumentViewBtn = null;
let instrumentLensBtn = null;
let instrumentViewState = null;
let instrumentLensState = null;
let instrumentOpticsBtn = null;
let instrumentOpticsState = null;
let instrumentUiSignature = '';
let instrumentReadoutAccumulator = 0;
let vintageOpticsPass = null;
const THEME_STORAGE_KEY = 'saturn-sim-theme';
const LANGUAGE_STORAGE_KEY = 'saturn-sim-language';
const clock = new THREE.Clock();
const surfaceMountPosition = new THREE.Vector3();
const enceladusWorldPosition = new THREE.Vector3();
const instrumentTelemetryPosition = new THREE.Vector3();
const MOBILE_UI_QUERY = '(max-width: 1024px), (pointer: coarse)';
const J2000_EPOCH_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const MS_PER_DAY = 86400000;

function getDaysSinceJ2000() {
  return (simulationDate.getTime() - J2000_EPOCH_MS) / MS_PER_DAY;
}

function refreshInstrumentControls(force = false) {
  if (!instrumentHud) return;

  const locked = Boolean(cameraController?.isInstrumentLocked && missionSim?.activeMission);
  const missionActive = Boolean(missionSim?.activeMission);
  const lensMode = cameraController?.activeLensMode || 'WAC';
  const fov = Math.round(cameraController?.camera?.fov ?? camera?.fov ?? 45);
  const opticsEnabled = cameraController?.opticsEnabled !== false;
  const signature = `${locked}|${missionActive}|${lensMode}|${fov}|${opticsEnabled}|${getLanguage()}`;
  if (!force && signature === instrumentUiSignature) return;
  instrumentUiSignature = signature;

  instrumentHud.hidden = !locked;

  if (instrumentViewBtn) {
    instrumentViewBtn.disabled = !missionActive;
    instrumentViewBtn.setAttribute('aria-pressed', String(locked));
    instrumentViewBtn.classList.toggle('active', locked);
  }
  if (instrumentViewState) {
    instrumentViewState.textContent = t(locked ? 'state.on' : 'state.off');
  }

  if (instrumentLensBtn) {
    instrumentLensBtn.disabled = !locked;
    instrumentLensBtn.setAttribute('aria-pressed', String(locked && lensMode === 'NAC'));
    instrumentLensBtn.classList.toggle('active', locked && lensMode === 'NAC');
  }
  if (instrumentLensState) {
    instrumentLensState.textContent = locked ? `${lensMode} ${fov}°` : t('state.off');
  }
  if (instrumentLensReadout) {
    instrumentLensReadout.textContent = `${lensMode} ${fov}°`;
  }

  if (instrumentOpticsBtn) {
    instrumentOpticsBtn.disabled = !locked;
    instrumentOpticsBtn.setAttribute('aria-pressed', String(locked && opticsEnabled));
    instrumentOpticsBtn.classList.toggle('active', locked && opticsEnabled);
  }
  if (instrumentOpticsState) {
    instrumentOpticsState.textContent = t(
      opticsEnabled ? 'mission.opticsEmulation' : 'mission.opticsRaw'
    );
  }
}

function updateInstrumentReadout(targetPosition) {
  if (!instrumentHud || instrumentHud.hidden || !targetPosition) return;
  const config = missionSim?.getActiveOpticalConfig();
  if (!config) return;

  const filterSuffix = config.instrumentName.includes('Cassini ISS') ? ' | FILTER: CL1+CL2' : '';
  if (instrumentName) {
    instrumentName.textContent = `${config.instrumentName}${filterSuffix}`;
  }
  if (instrumentMissionName) {
    instrumentMissionName.textContent = resolveLocalized(
      missionSim.activeMission.name,
      getLanguage()
    );
  }
  if (instrumentDistance) {
    const distanceKm = camera.position.distanceTo(targetPosition) * saturnSim.scaleFactor;
    instrumentDistance.textContent = `${Math.round(distanceKm).toLocaleString()} km`;
  }
  if (instrumentVelocity) {
    const velocityKmS = missionSim.getRelativeVelocityKmS(missionSim.currentU);
    instrumentVelocity.textContent = `${velocityKmS.toFixed(2)} km/s`;
  }
}

function setUiCollapsed(collapsed) {
  uiCollapsed = collapsed;
  document.body.classList.toggle('ui-collapsed', collapsed);

  const button = document.getElementById('btn-toggle-ui');
  if (!button) return;

  button.setAttribute('aria-expanded', String(!collapsed));
  const label = t(collapsed ? 'ui.showControls' : 'ui.hideControls');
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
}

function showBootstrapError(error) {
  console.error('Error crítico durante el bootstrap:', error);
  document.body.innerHTML = `<h2 style="color:red; text-align:center;">${t('error.bootstrap')}</h2>`;
}

async function bootstrapApp() {
  const uiToggleButton = document.getElementById('btn-toggle-ui');
  if (uiToggleButton) {
    uiToggleButton.addEventListener('click', () => setUiCollapsed(!uiCollapsed));
  }
  setUiCollapsed(window.matchMedia(MOBILE_UI_QUERY).matches);

  if (window.matchMedia('(max-width: 760px)').matches) {
    document.querySelectorAll('#hud details.control-section').forEach((section) => {
      section.open = false;
    });
  }

  try {
    // 1. Configuración base de Three.js
    const canvas = document.querySelector('#webgl-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Fundamental para evitar que las texturas en sRGB se vean deslavadas
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    scene = new THREE.Scene();

    // La cámara se configura inicialmente para encuadrar a Saturno.
    // La distancia real se fija tras construir el simulador con sus unidades.
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000000);
    camera.position.set(0, 18, 28);
    listener = new THREE.AudioListener();
    camera.add(listener);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    cameraController = new CameraController(camera, controls, { reducedMotion });
    watchReducedMotion((nextReduced) => {
      reducedMotion = nextReduced;
      cameraController?.setReducedMotion(nextReduced);
      flybyController?.setReducedMotion(nextReduced);
      tourController?.setReducedMotion(nextReduced);
    });

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.2, 0.5, 0.8)
    );
    vintageOpticsPass = new ShaderPass(VintageOpticsShader);
    vintageOpticsPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    composer.addPass(vintageOpticsPass);
    composer.addPass(new OutputPass());
    cameraController.setOpticsPass(vintageOpticsPass);

    labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(window.innerWidth, window.innerHeight);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.top = '0px';
    labelRenderer.domElement.style.left = '0px';
    labelRenderer.domElement.style.pointerEvents = 'none';
    labelRenderer.domElement.style.zIndex = '5';
    document.body.appendChild(labelRenderer.domElement);
  } catch (error) {
    showBootstrapError(error);
    return;
  }

  try {
    const snapshotExporter = new SnapshotExporter();
    // 2. Fase 0: cargar los activos mínimos para el primer frame
    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const maxTextureSize = renderer.capabilities.maxTextureSize ?? null;
    const params = new URLSearchParams(window.location.search);
    const e2eMode = params.get('e2e') === '1';
    const qualityTier = resolveQualityTier({
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      deviceMemory: navigator.deviceMemory ?? null,
      maxTextureSize,
      override: params.get('quality')
    });

    if (e2eMode) {
      setRandomSeed(Number(params.get('seed')) || 20261116);
      window.__E2E_READY__ = false;
    }

    const loaderProgress = document.getElementById('loader-progress');
    let lastProgressBucket = -1;
    const fetcher = new AssetFetcher({
      tier: qualityTier,
      maxAnisotropy,
      onProgress: (fraction) => {
        if (!loaderProgress) return;
        const pct = Math.min(100, Math.max(0, Math.round(fraction * 100)));
        const bucket = Math.floor(pct / 5);
        if (bucket !== lastProgressBucket || pct === 100) {
          lastProgressBucket = bucket;
          loaderProgress.textContent = `${pct} %`;
        }
      }
    });

    const assets = await fetcher.loadCriticalAssets();
    const envProbe = createEnvironmentProbe(assets.starmap);
    if (envProbe) {
      scene.environment = envProbe;
      scene.environmentIntensity = 1.0;
    } else if (assets.starmap) {
      scene.environment = assets.starmap;
      scene.environmentIntensity = 1.0;
    }
    scene.background = new THREE.Color(0x02030a);

    // 3. Inyectar dependencias a los simuladores
    simulationDate = e2eMode ? new Date(Date.UTC(2026, 10, 16, 12, 0, 0)) : new Date();
    const initialDaysSinceJ2000 = getDaysSinceJ2000();
    saturnSim = new SaturnSimulator(scene, assets, listener);
    starfieldSim = new StarfieldSimulator(scene, assets.galacticMap, maxAnisotropy);
    sunSim = new SunSimulator();
    scene.add(sunSim.mesh);
    solarLensFlare = new SolarLensFlare(scene, saturnSim, camera, assets.ringAlpha);

    titanSim = new TitanSimulator(scene, saturnSim, saturnSim.scaleFactor, assets, listener);
    titanSim.update(initialDaysSinceJ2000);
    enceladusSim = new EnceladusSimulator(
      scene,
      saturnSim,
      saturnSim.scaleFactor,
      assets,
      listener
    );
    enceladusSim.update(initialDaysSinceJ2000);
    if (e2eMode) {
      // Una sola emisión sembrada y congelada: capturas reproducibles.
      enceladusSim.update(initialDaysSinceJ2000, 0.016);
      enceladusSim.frozen = true;
    }
    mimasSim = new MimasSimulator(scene, saturnSim, saturnSim.scaleFactor, assets, listener);
    mimasSim.update(initialDaysSinceJ2000);
    tethysSim = new TethysSimulator(scene, saturnSim, saturnSim.scaleFactor, assets);
    tethysSim.update(initialDaysSinceJ2000);
    dioneSim = new DioneSimulator(scene, saturnSim, saturnSim.scaleFactor, assets);
    dioneSim.update(initialDaysSinceJ2000);
    rheaSim = new RheaSimulator(scene, saturnSim, saturnSim.scaleFactor, assets);
    rheaSim.update(initialDaysSinceJ2000);
    hyperionSim = new HyperionSimulator(scene, saturnSim, saturnSim.scaleFactor, assets);
    hyperionSim.update(initialDaysSinceJ2000);
    iapetusSim = new IapetusSimulator(scene, saturnSim, saturnSim.scaleFactor, assets);
    iapetusSim.update(initialDaysSinceJ2000);
    fRingSim = new FRingSimulator(scene, saturnSim, saturnSim.scaleFactor, qualityTier);
    diffuseRingsSim = new DiffuseRingsSimulator(scene, saturnSim);
    if (assets.minorMoons?.length === 135) {
      minorMoonsSim = new MinorMoonsSimulator(scene, assets.minorMoons);
      minorMoonsSim.update(initialDaysSinceJ2000);
    }
    comparisonMode = new ComparisonMode(scene, saturnSim, camera, assets);
    telemetryController = new TelemetryController(
      camera,
      cameraController,
      saturnSim.scaleFactor,
      saturnSim.sunDirection,
      () => simulationDate,
      () => {
        if (!cameraController?.isInstrumentLocked || !missionSim?.activeMission) return null;
        const config = missionSim.getActiveOpticalConfig();
        if (!config) return null;
        const moonMeshes = {
          TITAN: titanSim.mesh,
          ENCELADUS: enceladusSim.mesh,
          TETIS: tethysSim.mesh
        };
        const mesh = moonMeshes[config.targetKey];
        if (mesh) {
          mesh.getWorldPosition(instrumentTelemetryPosition);
          return { targetKey: config.targetKey, position: instrumentTelemetryPosition };
        }
        return { targetKey: config.targetKey, position: null };
      }
    );
    statsController = new StatsController(renderer);
    statsController.refresh();
    orbitPathsController = new OrbitPathsController([
      mimasSim,
      enceladusSim,
      tethysSim,
      dioneSim,
      rheaSim,
      hyperionSim,
      titanSim,
      iapetusSim
    ]);
    missionSim = new MissionSimulator(scene, saturnSim, camera, cameraController, titanSim, assets);
    opticalSceneSimulators = {
      saturnSim,
      titanSim,
      enceladusSim,
      tethysSim
    };

    // 4. Iluminar la Tierra con la misma dirección solar que usan los shaders
    const sunLight = new THREE.DirectionalLight(0xffffff, 2.6);
    sunLight.position.copy(saturnSim.sunDirection).multiplyScalar(1000);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x8899bb, 0.18));

    // 5. Encuadrar la órbita estándar de Saturno
    comparisonMode.resetCamera();
    controls.target.set(0, 0, 0);
    controls.update();

    // 6. Conectar la navegación del HUD
    const saturnBtn = document.getElementById('btn-saturn');
    const earthBtn = document.getElementById('btn-earth');
    const titanBtn = document.getElementById('btn-titan');
    const enceladusBtn = document.getElementById('btn-enceladus');
    const mimasBtn = document.getElementById('btn-mimas');
    const tethysBtn = document.getElementById('btn-tethys');
    const dioneBtn = document.getElementById('btn-dione');
    const rheaBtn = document.getElementById('btn-rhea');
    const hyperionBtn = document.getElementById('btn-hyperion');
    const iapetusBtn = document.getElementById('btn-iapetus');
    const surfaceEnceladusBtn = document.getElementById('btn-surface-enceladus');
    const surfaceMimasBtn = document.getElementById('btn-surface-mimas');
    const tourBtn = document.getElementById('btn-toggle-tour');
    const tourState = document.getElementById('tour-state');
    const tourHud = document.getElementById('tour-hud');
    const tourStepCounter = document.getElementById('tour-step-counter');
    const tourStopTitle = document.getElementById('tour-stop-title');
    const tourStopDesc = document.getElementById('tour-stop-desc');
    const tourProgressFill = document.getElementById('tour-progress-fill');
    const tourPrevBtn = document.getElementById('btn-tour-prev');
    const tourPauseBtn = document.getElementById('btn-tour-pause');
    const tourNextBtn = document.getElementById('btn-tour-next');
    const tourStopBtn = document.getElementById('btn-tour-stop');
    const flybyBtn = document.getElementById('btn-toggle-flyby');
    const flybyState = document.getElementById('flyby-state');
    const flybyHud = document.getElementById('flyby-hud');
    const flybyStepCounter = document.getElementById('flyby-step-counter');
    const flybyMoonSelector = document.getElementById('flyby-moon-selector');
    const flybyTitle = document.getElementById('flyby-title');
    const flybyTelemetry = document.getElementById('flyby-telemetry');
    const flybyProgressFill = document.getElementById('flyby-progress-fill');
    const flybyPrevBtn = document.getElementById('btn-flyby-prev');
    const flybyPauseBtn = document.getElementById('btn-flyby-pause');
    const flybyRegenerateBtn = document.getElementById('btn-flyby-regenerate');
    const flybyNextBtn = document.getElementById('btn-flyby-next');
    const flybyStopBtn = document.getElementById('btn-flyby-stop');
    const labelsBtn = document.getElementById('btn-toggle-labels');
    const orbitsBtn = document.getElementById('btn-toggle-orbits');
    const audioBtn = document.getElementById('btn-toggle-audio');
    const stormBtn = document.getElementById('btn-toggle-hexagon');
    const auroraBtn = document.getElementById('btn-toggle-aurora');
    const languageBtn = document.getElementById('btn-toggle-language');
    const themeBtn = document.getElementById('btn-toggle-theme');
    const themeLabel = document.getElementById('theme-label');
    const uiContainer = document.getElementById('ui-container');
    let stormEnabled = false;
    let auroraEnabled = false;
    const labelsState = document.getElementById('labels-state');
    const orbitsState = document.getElementById('orbits-state');
    const audioState = document.getElementById('audio-state');
    const hexagonState = document.getElementById('hexagon-state');
    const auroraState = document.getElementById('aurora-state');
    const timeSlider = document.getElementById('time-speed-slider');
    const timeSpeedValue = document.getElementById('time-speed-value');
    const timeMachineInput = document.getElementById('time-machine-input');
    const jumpTimeBtn = document.getElementById('btn-jump-time');
    const timeHistoryContainer = document.getElementById('time-machine-history');
    const timeHistoryList = document.getElementById('time-history-list');
    const missionSelector = document.getElementById('mission-selector');
    const followProbeBtn = document.getElementById('btn-follow-probe');
    const followState = document.getElementById('follow-state');
    const missionDescription = document.getElementById('mission-description');
    instrumentHud = document.getElementById('instrument-hud');
    instrumentMissionName = document.getElementById('instrument-mission-name');
    instrumentName = document.getElementById('instrument-name');
    instrumentDistance = document.getElementById('instrument-distance');
    instrumentVelocity = document.getElementById('instrument-velocity');
    instrumentLensReadout = document.getElementById('instrument-lens-readout');
    instrumentViewBtn = document.getElementById('btn-instrument-view');
    instrumentLensBtn = document.getElementById('btn-instrument-lens');
    instrumentViewState = document.getElementById('instrument-view-state');
    instrumentLensState = document.getElementById('instrument-lens-state');
    instrumentOpticsBtn = document.getElementById('btn-optics-mode');
    instrumentOpticsState = document.getElementById('optics-mode-state');
    const snapshotBtn = document.getElementById('btn-snapshot');
    const snapshotInstrumentBtn = document.getElementById('btn-snapshot-instrument');
    const shutterFlash = document.getElementById('shutter-flash');
    let timeHistory = loadTimeHistory();
    let activeHistoryDate = null;
    let followProbe = false;
    const timeButtons = [
      { element: document.getElementById('btn-time-pause'), scale: 0.0 },
      { element: document.getElementById('btn-time-1'), scale: 1.0 },
      { element: document.getElementById('btn-time-10'), scale: 10.0 },
      { element: document.getElementById('btn-time-100'), scale: 100.0 }
    ].filter(({ element }) => element);

    if (timeMachineInput) {
      timeMachineInput.value = simulationDate.toISOString().slice(0, 10);
    }

    const renderTourUi = (state = tourController?.getState()) => {
      if (!state) return;
      const { isActive, isPaused, currentIndex, totalStops, currentStop, progress } = state;

      if (tourBtn) {
        tourBtn.setAttribute('aria-pressed', String(isActive));
        tourBtn.classList.toggle('active', isActive);
      }
      if (tourState) {
        tourState.textContent = t(isActive ? 'state.on' : 'state.off');
      }
      if (tourHud) {
        tourHud.hidden = !isActive;
      }
      if (tourStepCounter) {
        const currentStr = String(currentIndex + 1).padStart(2, '0');
        const totalStr = String(totalStops).padStart(2, '0');
        tourStepCounter.textContent = `${currentStr} / ${totalStr}`;
      }
      if (tourStopTitle && currentStop) {
        tourStopTitle.textContent = t(currentStop.titleKey);
      }
      if (tourStopDesc && currentStop) {
        tourStopDesc.textContent = t(currentStop.descriptionKey);
      }
      if (tourProgressFill) {
        tourProgressFill.style.width = `${Math.round(progress * 1000) / 10}%`;
      }
      if (tourPauseBtn) {
        tourPauseBtn.setAttribute('aria-pressed', String(isPaused));
        tourPauseBtn.classList.toggle('active', isPaused);
        tourPauseBtn.textContent = t(isPaused ? 'tour.resume' : 'tour.pause');
      }
    };

    tourController = new TourController({
      targetsByKey: {
        saturn: saturnSim.saturnMesh,
        mimas: mimasSim.mesh,
        enceladus: enceladusSim.mesh,
        tethys: tethysSim.mesh,
        dione: dioneSim.mesh,
        rhea: rheaSim.mesh,
        hyperion: hyperionSim.mesh,
        titan: titanSim.mesh,
        iapetus: iapetusSim.mesh
      },
      cameraController,
      reducedMotion,
      onStopChange: () => {
        if (orbitPathsController && cameraController) {
          orbitPathsController.setActiveTarget(cameraController.currentTarget);
        }
        telemetryController?.refresh();
      },
      onStateChange: (state) => {
        renderTourUi(state);
      }
    });

    const renderFlybyUi = (state = flybyController?.getState()) => {
      if (!state) return;
      const {
        isActive,
        isPaused,
        selectedMoonKey,
        currentMoonIndex,
        totalMoons,
        targetKey,
        profileTitleKey,
        periapsisAltitudeKm,
        currentDistanceKm,
        progress
      } = state;

      if (flybyBtn) {
        flybyBtn.setAttribute('aria-pressed', String(isActive));
        flybyBtn.classList.toggle('active', isActive);
      }
      if (flybyState) {
        flybyState.textContent = t(isActive ? 'state.on' : 'state.off');
      }
      if (flybyHud) {
        flybyHud.hidden = !isActive;
      }
      if (flybyStepCounter) {
        const currentStr = String(currentMoonIndex + 1).padStart(2, '0');
        const totalStr = String(totalMoons).padStart(2, '0');
        flybyStepCounter.textContent = `${currentStr} / ${totalStr}`;
      }
      if (flybyMoonSelector && flybyMoonSelector.value !== selectedMoonKey) {
        flybyMoonSelector.value = selectedMoonKey || 'auto';
      }
      if (flybyTitle) {
        const moonLabel = targetKey ? t(`body.${targetKey}`) : '—';
        const profileLabel = profileTitleKey ? t(profileTitleKey) : '';
        flybyTitle.textContent = profileLabel ? `${moonLabel} · ${profileLabel}` : moonLabel;
      }
      if (flybyTelemetry) {
        const periStr = `${Math.round(periapsisAltitudeKm || 0).toLocaleString()} km`;
        const distStr = `${Math.round(currentDistanceKm || 0).toLocaleString()} km`;
        flybyTelemetry.textContent = `${t('flyby.periapsis')} ${periStr} · ${t('flyby.distance')} ${distStr}`;
      }
      if (flybyProgressFill) {
        flybyProgressFill.style.width = `${Math.round(progress * 1000) / 10}%`;
      }
      if (flybyPauseBtn) {
        flybyPauseBtn.setAttribute('aria-pressed', String(isPaused));
        flybyPauseBtn.classList.toggle('active', isPaused);
        flybyPauseBtn.textContent = t(isPaused ? 'flyby.resume' : 'flyby.pause');
      }
    };

    flybyController = new FlybyController({
      targetsByKey: {
        dione: dioneSim.mesh,
        rhea: rheaSim.mesh,
        titan: titanSim.mesh,
        enceladus: enceladusSim.mesh,
        mimas: mimasSim.mesh,
        tethys: tethysSim.mesh,
        hyperion: hyperionSim.mesh,
        iapetus: iapetusSim.mesh
      },
      sunDirection: saturnSim.sunDirection,
      scaleFactor: saturnSim.scaleFactor,
      cameraController,
      scene,
      reducedMotion,
      onTargetChange: () => {
        if (orbitPathsController && cameraController) {
          orbitPathsController.setActiveTarget(cameraController.currentTarget);
        }
        telemetryController?.refresh();
      },
      onStateChange: (state) => {
        renderFlybyUi(state);
      }
    });

    controls.addEventListener('start', () => {
      if (tourController?.isActive) {
        cameraController.cancelTransition();
        if (!tourController.isPaused) {
          tourController.pause();
        }
      }
    });

    if (tourBtn) {
      tourBtn.addEventListener('click', () => {
        clearFollowProbe();
        flybyController?.stop();
        tourController.toggle();
      });
    }
    if (tourPrevBtn) {
      tourPrevBtn.addEventListener('click', () => {
        clearFollowProbe();
        flybyController?.stop();
        tourController.prev();
      });
    }
    if (tourPauseBtn) {
      tourPauseBtn.addEventListener('click', () => {
        tourController.togglePause();
      });
    }
    if (tourNextBtn) {
      tourNextBtn.addEventListener('click', () => {
        clearFollowProbe();
        flybyController?.stop();
        tourController.next();
      });
    }
    if (tourStopBtn) {
      tourStopBtn.addEventListener('click', () => {
        tourController.stop();
      });
    }

    if (flybyBtn) {
      flybyBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController?.stop();
        flybyController.toggle();
      });
    }
    if (flybyMoonSelector) {
      flybyMoonSelector.addEventListener('change', () => {
        clearFollowProbe();
        tourController?.stop();
        flybyController.selectMoon(flybyMoonSelector.value);
      });
    }
    if (flybyPrevBtn) {
      flybyPrevBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController?.stop();
        flybyController.prevMoon();
      });
    }
    if (flybyPauseBtn) {
      flybyPauseBtn.addEventListener('click', () => {
        flybyController.togglePause();
      });
    }
    if (flybyRegenerateBtn) {
      flybyRegenerateBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController?.stop();
        flybyController.regeneratePath();
      });
    }
    if (flybyNextBtn) {
      flybyNextBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController?.stop();
        flybyController.nextMoon();
      });
    }
    if (flybyStopBtn) {
      flybyStopBtn.addEventListener('click', () => {
        flybyController.stop();
      });
    }

    if (saturnBtn) {
      saturnBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(saturnSim.saturnMesh, 3.0);
      });
    }

    if (earthBtn) {
      earthBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        comparisonMode.earthMesh.visible = true;
        cameraController.focusOn(comparisonMode.earthMesh, 5.0);
      });
    }

    if (titanBtn) {
      titanBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(titanSim.mesh, 5.0);
      });
    }

    if (enceladusBtn) {
      enceladusBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(enceladusSim.mesh, 5.0);
      });
    }

    if (mimasBtn) {
      mimasBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(mimasSim.mesh, 8.0, 0.0);
      });
    }

    if (tethysBtn) {
      tethysBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(tethysSim.mesh, 5.0);
      });
    }

    if (dioneBtn) {
      dioneBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(dioneSim.mesh, 5.0);
      });
    }

    if (rheaBtn) {
      rheaBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(rheaSim.mesh, 5.0);
      });
    }

    if (hyperionBtn) {
      hyperionBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(hyperionSim.mesh, 6.0);
      });
    }

    if (iapetusBtn) {
      iapetusBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.focusOn(iapetusSim.mesh, 5.0);
      });
    }

    if (surfaceEnceladusBtn) {
      surfaceEnceladusBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.landOnSurface(enceladusSim);
      });
    }

    if (surfaceMimasBtn) {
      surfaceMimasBtn.addEventListener('click', () => {
        clearFollowProbe();
        tourController.stop();
        flybyController?.stop();
        cameraController.landOnSurface(mimasSim);
      });
    }

    const updateLabelsButton = () => {
      const visible = document.body.classList.contains('show-labels');
      minorMoonsSim?.setLabelsVisible(visible);
      if (!labelsBtn) return;
      labelsBtn.setAttribute('aria-pressed', String(visible));
      labelsBtn.classList.toggle('active', visible);
      if (labelsState) labelsState.textContent = t(visible ? 'state.on' : 'state.off');
    };

    const updateOrbitsButton = () => {
      if (!orbitsBtn) return;
      orbitsBtn.setAttribute('aria-pressed', String(orbitsEnabled));
      orbitsBtn.classList.toggle('active', orbitsEnabled);
      if (orbitsState) orbitsState.textContent = t(orbitsEnabled ? 'state.on' : 'state.off');
    };

    const updateFollowButton = () => {
      if (!followProbeBtn) return;
      followProbeBtn.disabled = !missionSim?.activeMission;
      followProbeBtn.setAttribute('aria-pressed', String(followProbe));
      followProbeBtn.classList.toggle('active', followProbe);
      if (followState) followState.textContent = t(followProbe ? 'state.on' : 'state.off');
    };

    const clearFollowProbe = () => {
      followProbe = false;
      updateFollowButton();
    };

    const updateAudioButton = () => {
      if (!audioBtn) return;
      audioBtn.setAttribute('aria-pressed', String(audioEnabled));
      audioBtn.classList.toggle('active', audioEnabled);
      if (audioState) audioState.textContent = t(audioEnabled ? 'state.on' : 'state.off');
    };

    const updateLanguageState = () => {
      const activeLang = getLanguage();
      if (languageBtn) languageBtn.dataset.activeLang = activeLang;
    };

    const applyTheme = (theme) => {
      currentTheme = theme === 'light' ? 'light' : 'dark';
      const isLight = currentTheme === 'light';

      if (uiContainer) {
        uiContainer.classList.toggle('light', isLight);
      }

      if (themeBtn) {
        themeBtn.dataset.theme = currentTheme;
        themeBtn.setAttribute('aria-pressed', String(isLight));
        const ariaKey = isLight ? 'theme.toDarkAria' : 'theme.toLightAria';
        themeBtn.dataset.i18nAriaLabel = ariaKey;
        themeBtn.setAttribute('aria-label', t(ariaKey));
      }

      if (themeLabel) {
        const labelKey = isLight ? 'theme.light' : 'theme.dark';
        themeLabel.dataset.i18n = labelKey;
        themeLabel.textContent = t(labelKey);
      }
    };

    const updateAuroraButton = () => {
      if (!auroraBtn) return;
      auroraBtn.setAttribute('aria-pressed', String(auroraEnabled));
      auroraBtn.classList.toggle('active', auroraEnabled);
      if (auroraState) auroraState.textContent = t(auroraEnabled ? 'state.on' : 'state.off');
    };

    const updateStormButton = () => {
      if (!stormBtn) return;
      stormBtn.setAttribute('aria-pressed', String(stormEnabled));
      stormBtn.classList.toggle('active', stormEnabled);
      if (hexagonState) hexagonState.textContent = t(stormEnabled ? 'state.on' : 'state.off');
    };

    if (stormBtn) {
      stormBtn.addEventListener('click', () => {
        stormEnabled = !stormEnabled;
        saturnSim.saturnMesh.material.uniforms.uStormIntensity.value = stormEnabled ? 1.0 : 0.0;
        updateStormButton();
      });
    }

    if (auroraBtn) {
      auroraBtn.addEventListener('click', () => {
        auroraEnabled = !auroraEnabled;
        saturnSim.saturnMesh.material.uniforms.uAuroraIntensity.value = auroraEnabled ? 1.5 : 0.0;
        updateAuroraButton();
      });
    }

    if (labelsBtn) {
      labelsBtn.addEventListener('click', () => {
        document.body.classList.toggle('show-labels');
        updateLabelsButton();
      });
    }

    if (orbitsBtn) {
      orbitsBtn.addEventListener('click', () => {
        orbitsEnabled = !orbitsEnabled;
        orbitPathsController.setEnabled(orbitsEnabled);
        orbitPathsController.setActiveTarget(cameraController.currentTarget);
        updateOrbitsButton();
      });
    }

    const attachAmbientSound = (sim, targetObject, buffer, refDistance) => {
      if (!sim || !targetObject || !buffer || !listener || sim.ambientSound) return;
      const sound = new THREE.PositionalAudio(listener);
      sound.setBuffer(buffer);
      sound.setLoop(true);
      sound.setRefDistance(refDistance);
      sound.setMaxDistance(refDistance * 10);
      targetObject.add(sound);
      sim.ambientSound = sound;
    };

    let audioLoadPromise = null;
    const ensureAudioLoaded = async () => {
      if (!audioLoadPromise) {
        audioLoadPromise = fetcher.loadAudioAssets().then((audioAssets) => {
          attachAmbientSound(
            saturnSim,
            saturnSim.saturnMesh,
            audioAssets.saturnAudioBuffer,
            saturnSim.eqRadius * 2
          );
          attachAmbientSound(
            titanSim,
            titanSim.mesh,
            audioAssets.titanAudioBuffer,
            titanSim.radius * 2
          );
          attachAmbientSound(
            enceladusSim,
            enceladusSim.mesh,
            audioAssets.enceladusAudioBuffer,
            enceladusSim.radius * 2
          );
          attachAmbientSound(
            mimasSim,
            mimasSim.mesh,
            audioAssets.mimasAudioBuffer,
            mimasSim.radius * 2
          );
        });
      }
      return audioLoadPromise;
    };

    if (audioBtn) {
      audioBtn.addEventListener('click', async () => {
        if (listener.context.state === 'suspended') {
          try {
            await listener.context.resume();
          } catch (error) {
            console.warn('Audio opcional no disponible:', error);
            updateAudioButton();
            return;
          }
        }

        if (audioEnabled) {
          audioEnabled = false;
          [
            saturnSim.ambientSound,
            titanSim.ambientSound,
            enceladusSim.ambientSound,
            mimasSim.ambientSound
          ]
            .filter(Boolean)
            .forEach((sound) => {
              if (sound.isPlaying) sound.pause();
            });
          updateAudioButton();
          return;
        }

        try {
          await ensureAudioLoaded();
        } catch (error) {
          audioLoadPromise = null;
          console.warn('Audio opcional no disponible:', error);
          updateAudioButton();
          return;
        }

        const ambientSounds = [
          saturnSim.ambientSound,
          titanSim.ambientSound,
          enceladusSim.ambientSound,
          mimasSim.ambientSound
        ].filter(Boolean);

        if (ambientSounds.length === 0) {
          audioLoadPromise = null;
          updateAudioButton();
          return;
        }

        audioEnabled = true;
        ambientSounds.forEach((sound) => {
          if (!sound.isPlaying) sound.play();
        });
        updateAudioButton();
      });
    }

    const setTimeScale = (scale, activeButton = null, syncSlider = true) => {
      timeScale = scale;

      const matchedButton =
        activeButton ??
        (timeButtons.find(({ scale: preset }) => Math.abs(preset - scale) < 1e-6)?.element || null);

      timeButtons.forEach(({ element }) => {
        const isActive = element === matchedButton;
        element.classList.toggle('active', isActive);
        element.setAttribute('aria-pressed', String(isActive));
      });

      const formatted = formatTimeScale(scale);
      if (timeSpeedValue) {
        timeSpeedValue.textContent = formatted;
      }

      if (timeSlider) {
        if (syncSlider) {
          timeSlider.value = String(scaleToSliderPosition(scale));
        }
        timeSlider.style.setProperty('--slider-progress', `${Number(timeSlider.value)}%`);
        timeSlider.setAttribute('aria-valuetext', formatted);
      }
    };

    timeButtons.forEach(({ element, scale }) => {
      element.addEventListener('click', () => setTimeScale(scale, element, true));
    });

    if (timeSlider) {
      timeSlider.addEventListener('input', () => {
        const nextScale = sliderPositionToScale(timeSlider.value);
        setTimeScale(nextScale, null, false);
      });
    }

    setTimeScale(timeScale);

    const stepSimulationByMs = (deltaMs) => {
      simulationDate.setTime(simulationDate.getTime() + deltaMs);
      orbitalTime += deltaMs / 1000;
      if (timeMachineInput) {
        timeMachineInput.value = simulationDate.toISOString().slice(0, 10);
      }
      const daysSinceJ2000 = getDaysSinceJ2000();
      titanSim?.update(daysSinceJ2000);
      enceladusSim?.update(daysSinceJ2000, 0);
      mimasSim?.update(daysSinceJ2000);
      tethysSim?.update(daysSinceJ2000);
      dioneSim?.update(daysSinceJ2000);
      rheaSim?.update(daysSinceJ2000);
      hyperionSim?.update(daysSinceJ2000);
      iapetusSim?.update(daysSinceJ2000);
      minorMoonsSim?.update(daysSinceJ2000);
      missionSim?.update(daysSinceJ2000);
      telemetryController?.refresh();
    };

    [
      { id: 'btn-time-back-minute', deltaMs: -60 * 1000 },
      { id: 'btn-time-back-hour', deltaMs: -3600 * 1000 },
      { id: 'btn-time-back-day', deltaMs: -86400 * 1000 },
      { id: 'btn-time-forward-minute', deltaMs: 60 * 1000 },
      { id: 'btn-time-forward-hour', deltaMs: 3600 * 1000 },
      { id: 'btn-time-forward-day', deltaMs: 86400 * 1000 }
    ].forEach(({ id, deltaMs }) => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', () => stepSimulationByMs(deltaMs));
      }
    });

    const renderTimeHistory = () => {
      if (!timeHistoryContainer || !timeHistoryList) return;

      timeHistoryContainer.hidden = timeHistory.length === 0;
      timeHistoryList.replaceChildren();

      timeHistory.forEach((dateStr) => {
        const itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = 'time-history-item';
        itemBtn.dataset.date = dateStr;
        itemBtn.textContent = dateStr;
        itemBtn.setAttribute('aria-label', `${t('time.historyJumpAria')}: ${dateStr}`);

        const isActive = dateStr === activeHistoryDate;
        itemBtn.classList.toggle('active', isActive);
        if (isActive) {
          itemBtn.setAttribute('aria-current', 'date');
        }

        itemBtn.addEventListener('click', () => {
          jumpToDateString(dateStr);
        });

        timeHistoryList.appendChild(itemBtn);
      });
    };

    const rememberDate = (dateStr) => {
      activeHistoryDate = dateStr;
      timeHistory = pushTimeHistory(timeHistory, dateStr);
      saveTimeHistory(timeHistory);
      renderTimeHistory();
    };

    const jumpToDateString = (dateStr) => {
      const selectedDate = parseUtcDateString(dateStr);
      if (!selectedDate) return;

      simulationDate = selectedDate;
      if (timeMachineInput) {
        timeMachineInput.value = dateStr;
      }
      rememberDate(dateStr);
      setTimeScale(0.0);
      telemetryController?.refresh();
    };

    const jumpToSelectedDate = () => {
      const selectedDateStr = timeMachineInput?.value;
      if (!selectedDateStr) return;
      jumpToDateString(selectedDateStr);
    };

    renderTimeHistory();

    if (jumpTimeBtn) {
      jumpTimeBtn.addEventListener('click', jumpToSelectedDate);
    }

    if (timeMachineInput) {
      timeMachineInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          jumpToSelectedDate();
        }
      });
    }

    const selectMission = (missionKey) => {
      if (cameraController.isInstrumentLocked) {
        cameraController.exitInstrumentView();
      }

      if (!missionKey) {
        missionSim.clearMission();
        clearFollowProbe();
        refreshInstrumentControls(true);
        if (missionDescription) {
          missionDescription.hidden = true;
          missionDescription.textContent = '';
        }
        cameraController.focusOn(saturnSim.saturnMesh, 3.0);
        telemetryController?.refresh();
        return;
      }

      const mission = missionSim.loadMission(missionKey, getDaysSinceJ2000());
      if (!mission) return;

      simulationDate = new Date(mission.timestamp);
      const dateStr = mission.timestamp.slice(0, 10);
      if (timeMachineInput) {
        timeMachineInput.value = dateStr;
      }
      rememberDate(dateStr);

      titanSim.update(getDaysSinceJ2000());
      missionSim.update(getDaysSinceJ2000());
      setTimeScale(e2eMode ? 0 : 100);
      clearFollowProbe();
      missionSim.frameMission();
      refreshInstrumentControls(true);

      if (missionDescription) {
        missionDescription.textContent = `${mission.dateLabel} — ${resolveLocalized(mission.description, getLanguage())}`;
        missionDescription.hidden = false;
      }
      telemetryController?.refresh();
    };

    if (missionSelector) {
      missionSelector.addEventListener('change', () => {
        tourController?.stop();
        flybyController?.stop();
        selectMission(missionSelector.value);
      });
    }

    if (followProbeBtn) {
      followProbeBtn.addEventListener('click', () => {
        if (!missionSim.activeMission) return;
        tourController?.stop();
        flybyController?.stop();
        if (cameraController.isInstrumentLocked) {
          cameraController.exitInstrumentView();
          refreshInstrumentControls(true);
        }
        followProbe = !followProbe;
        updateFollowButton();
        if (followProbe) {
          cameraController.focusOnObject(
            missionSim.probeGroup,
            missionSim.getFollowDistance(),
            0.25
          );
        } else {
          missionSim.frameMission();
        }
      });
    }

    if (instrumentViewBtn) {
      instrumentViewBtn.addEventListener('click', () => {
        if (!missionSim.activeMission) return;
        tourController?.stop();
        flybyController?.stop();

        clearFollowProbe();

        if (cameraController.isInstrumentLocked) {
          cameraController.exitInstrumentView();
          missionSim.frameMission();
        } else {
          cameraController.engageInstrumentView(missionSim);
        }
        refreshInstrumentControls(true);
      });
    }

    if (instrumentLensBtn) {
      instrumentLensBtn.addEventListener('click', () => {
        if (!cameraController.isInstrumentLocked) return;
        cameraController.toggleInstrumentLens();
        refreshInstrumentControls(true);
      });
    }

    if (instrumentOpticsBtn) {
      instrumentOpticsBtn.addEventListener('click', () => {
        if (!cameraController.isInstrumentLocked) return;
        cameraController.toggleOpticsEmulation();
        refreshInstrumentControls(true);
      });
    }

    const opticalTargetNames = {
      SATURN: 'SATURN',
      TITAN: 'TITAN',
      ENCELADUS: 'ENCELADUS',
      TETIS: 'TETIS',
      RING_F: 'RING F',
      VELOCITY_VECTOR: 'VELOCITY VECTOR'
    };
    const bodyTargetNames = new Set([
      'Saturn',
      'Titan',
      'Enceladus',
      'Mimas',
      'Tethys',
      'Dione',
      'Rhea',
      'Hyperion',
      'Iapetus',
      'Earth'
    ]);

    const buildSnapshotSceneState = () => {
      const targetPosition = new THREE.Vector3();
      let targetName = 'SATURN';

      if (cameraController.isInstrumentLocked && missionSim?.activeMission) {
        const config = missionSim.getActiveOpticalConfig();
        const opticalTarget = missionSim.getOpticalTargetPosition(
          missionSim.currentU,
          opticalSceneSimulators
        );
        if (opticalTarget) {
          targetPosition.copy(opticalTarget);
        }
        targetName = opticalTargetNames[config?.targetKey] || 'SATURN';
      } else {
        const currentTarget = cameraController.currentTarget;
        if (currentTarget?.getWorldPosition && bodyTargetNames.has(currentTarget.name)) {
          currentTarget.getWorldPosition(targetPosition);
          targetName = currentTarget.name.toUpperCase();
        }
      }

      const activeMission = missionSim?.activeMission;
      const missionName = activeMission
        ? resolveLocalized(activeMission.name, getLanguage())
        : 'FREE FLIGHT';
      let instrumentName = 'FREE ORBITAL CAM | HDR RAW';

      if (activeMission && cameraController.isInstrumentLocked) {
        const config = missionSim.getActiveOpticalConfig();
        if (config) {
          const filter = config.instrumentName.includes('Cassini ISS') ? ' | FILTER: CL1+CL2' : '';
          const optics = cameraController.opticsEnabled ? '' : ' | RAW';
          instrumentName = `${config.instrumentName}${filter}${optics} | FOV ${camera.fov.toFixed(1)}°`;
        }
      }

      return {
        simulationDate: new Date(simulationDate),
        sunDirection: saturnSim.sunDirection,
        targetName,
        targetPosition,
        scaleFactor: saturnSim.scaleFactor,
        saturnEqRadius: saturnSim.eqRadius,
        missionName,
        instrumentName
      };
    };

    const triggerShutterFlash = () => {
      if (!shutterFlash) return;
      shutterFlash.classList.remove('flash');
      void shutterFlash.offsetWidth;
      shutterFlash.classList.add('flash');
      window.setTimeout(() => shutterFlash.classList.remove('flash'), 300);
    };

    const captureSnapshot = () => {
      triggerShutterFlash();
      snapshotExporter.capture(composer, camera, buildSnapshotSceneState());
    };

    if (snapshotBtn) {
      snapshotBtn.addEventListener('click', captureSnapshot);
    }
    if (snapshotInstrumentBtn) {
      snapshotInstrumentBtn.addEventListener('click', captureSnapshot);
    }

    updateFollowButton();
    refreshInstrumentControls(true);

    const updateDynamicLanguage = () => {
      saturnSim.label.element.textContent = t('body.saturn');
      titanSim.label.element.textContent = t('body.titan');
      enceladusSim.label.element.textContent = t('body.enceladus');
      mimasSim.label.element.textContent = t('body.mimas');
      tethysSim.label.element.textContent = t('body.tethys');
      dioneSim.label.element.textContent = t('body.dione');
      rheaSim.label.element.textContent = t('body.rhea');
      hyperionSim.label.element.textContent = t('body.hyperion');
      iapetusSim.label.element.textContent = t('body.iapetus');
      comparisonMode.label.element.textContent = t('body.earth');
      minorMoonsSim?.refreshLanguage?.();
      if (missionSim?.activeMission && missionDescription) {
        const mission = missionSim.activeMission;
        missionDescription.textContent = `${mission.dateLabel} — ${resolveLocalized(mission.description, getLanguage())}`;
      }
      missionSim?.refreshLanguage?.();
      setUiCollapsed(uiCollapsed);
      updateLabelsButton();
      updateOrbitsButton();
      updateFollowButton();
      refreshInstrumentControls(true);
      updateAudioButton();
      updateLanguageState();
      updateStormButton();
      updateAuroraButton();
      telemetryController.refresh();
      statsController.refresh();
      renderTimeHistory();
      renderTourUi();
      renderFlybyUi();
      applyTheme(currentTheme);
    };

    document.addEventListener('languagechange', updateDynamicLanguage);

    if (languageBtn) {
      languageBtn.addEventListener('click', () => {
        const nextLanguage = getLanguage() === 'es' ? 'en' : 'es';
        setLanguage(nextLanguage);
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
        } catch {
          // Ignorar errores de almacenamiento en entornos restringidos.
        }
      });
    }

    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const nextTheme = currentTheme === 'light' ? 'dark' : 'light';
        applyTheme(nextTheme);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
        } catch {
          // Ignorar errores de almacenamiento en entornos restringidos.
        }
      });
    }

    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        currentTheme = savedTheme;
      }
    } catch {
      // Usar el tema oscuro por defecto.
    }

    let initialLanguage = 'es';
    try {
      const savedLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedLanguage === 'es' || savedLanguage === 'en') {
        initialLanguage = savedLanguage;
      }
    } catch {
      // Usar español por defecto.
    }

    applyTheme(currentTheme);
    setLanguage(initialLanguage);

    // 7. Iniciar el bucle de renderizado solo cuando todo está listo
    window.addEventListener('resize', onWindowResize);

    // Ocultar pantalla de carga del DOM si existe
    const loaderUi = document.getElementById('loader');
    if (loaderUi) loaderUi.style.display = 'none';

    if (e2eMode) setTimeScale(0);

    clock.start();
    tick();

    // Fase 1: cargar modelos, texturas de lunas y catálogo de lunas menores en segundo plano
    fetcher
      .loadBackgroundAssets()
      .then((bgAssets) => {
        mimasSim?.applyMoonTextures({
          color: bgAssets.mimasColor,
          normal: bgAssets.mimasNormal,
          ao: bgAssets.mimasAo
        });
        mimasSim?.applyMimasModel(bgAssets.models?.mimas);
        tethysSim?.applyMoonTextures({
          color: bgAssets.tethysColor,
          normal: bgAssets.tethysNormal,
          ao: bgAssets.tethysAo
        });
        dioneSim?.applyMoonTextures({
          color: bgAssets.dioneColor,
          normal: bgAssets.dioneNormal,
          ao: bgAssets.dioneAo
        });
        rheaSim?.applyMoonTextures({
          color: bgAssets.rheaColor,
          normal: bgAssets.rheaNormal,
          ao: bgAssets.rheaAo
        });
        iapetusSim?.applyMoonTextures({
          color: bgAssets.iapetusColor,
          normal: bgAssets.iapetusNormal,
          ao: bgAssets.iapetusAo
        });
        titanSim?.applyTitanModel(bgAssets.models?.titan);
        enceladusSim?.applyEnceladusModel(bgAssets.models?.enceladus);
        hyperionSim?.applyHyperionModel(bgAssets.models?.hyperion);
        missionSim?.setProbeModels(bgAssets.models);

        if (!minorMoonsSim && bgAssets.minorMoons?.length === 135) {
          minorMoonsSim = new MinorMoonsSimulator(scene, bgAssets.minorMoons);
          minorMoonsSim.setLabelsVisible(document.body.classList.contains('show-labels'));
          minorMoonsSim.update(getDaysSinceJ2000());
        }
        statsController?.refresh();
      })
      .catch((error) => {
        console.warn('Error cargando activos en segundo plano:', error);
      })
      .finally(() => {
        if (e2eMode) window.__E2E_READY__ = true;
      });
  } catch (error) {
    showBootstrapError(error);
  }
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
  if (vintageOpticsPass) {
    vintageOpticsPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
  }
}

function tick() {
  requestAnimationFrame(tick);

  // El tiempo alimenta la rotación kepleriana diferencial de los anillos
  const deltaTime = clock.getDelta();
  if (vintageOpticsPass) {
    vintageOpticsPass.uniforms.uTime.value = reducedMotion ? 0 : clock.elapsedTime;
  }
  orbitalTime += deltaTime * timeScale;
  simulationDate.setTime(simulationDate.getTime() + deltaTime * timeScale * 1000);
  const daysSinceJ2000 = getDaysSinceJ2000();

  if (saturnSim && saturnSim.ringsMesh) {
    saturnSim.ringsMesh.material.uniforms.uTime.value = orbitalTime;
  }
  if (saturnSim && saturnSim.saturnMesh) {
    saturnSim.saturnMesh.material.uniforms.uTime.value = orbitalTime;
  }
  if (titanSim) {
    titanSim.update(daysSinceJ2000);
  }
  if (enceladusSim) {
    enceladusSim.update(daysSinceJ2000, deltaTime);
  }
  if (mimasSim) {
    mimasSim.update(daysSinceJ2000);
  }
  if (tethysSim) {
    tethysSim.update(daysSinceJ2000);
  }
  if (dioneSim) {
    dioneSim.update(daysSinceJ2000);
  }
  if (rheaSim) {
    rheaSim.update(daysSinceJ2000);
  }
  if (hyperionSim) {
    hyperionSim.update(daysSinceJ2000);
  }
  if (iapetusSim) {
    iapetusSim.update(daysSinceJ2000);
  }
  if (fRingSim) {
    fRingSim.update(orbitalTime);
  }
  if (diffuseRingsSim) {
    enceladusSim.mesh.getWorldPosition(enceladusWorldPosition);
    diffuseRingsSim.update(orbitalTime, enceladusWorldPosition);
  }
  if (minorMoonsSim) {
    minorMoonsSim.update(daysSinceJ2000);
  }
  if (missionSim) {
    missionSim.update(daysSinceJ2000);
  }

  refreshInstrumentControls();

  if (cameraController?.isInstrumentLocked && missionSim?.activeMission) {
    missionSim.instrumentMount.getWorldPosition(camera.position);
    const opticalTarget = missionSim.getOpticalTargetPosition(
      missionSim.currentU,
      opticalSceneSimulators
    );
    if (opticalTarget) {
      camera.lookAt(opticalTarget);
    }

    missionSim.pathGroup.visible = false;
    labelRenderer.domElement.style.visibility = 'hidden';
    instrumentReadoutAccumulator += deltaTime;
    if (instrumentReadoutAccumulator >= 0.1) {
      instrumentReadoutAccumulator = 0;
      updateInstrumentReadout(opticalTarget);
    }
  } else {
    if (missionSim) {
      missionSim.pathGroup.visible = true;
    }
    labelRenderer.domElement.style.visibility = '';

    // Sigue al objetivo activo y actualiza la inercia de OrbitControls.
    if (cameraController) {
      cameraController.update();
    }

    if (cameraController?.isSurfaceLocked && cameraController.surfaceMount) {
      cameraController.surfaceMount.getWorldPosition(surfaceMountPosition);
      camera.position.copy(surfaceMountPosition);
      camera.lookAt(0, 0, 0);
    }
  }

  if (tourController) {
    tourController.update(deltaTime);
  }
  if (flybyController) {
    flybyController.setTrajectoryVisible(!cameraController?.isInstrumentLocked);
    flybyController.update(deltaTime);
  }

  if (sunSim) {
    sunSim.update(camera, saturnSim.sunDirection);
  }
  if (solarLensFlare) {
    solarLensFlare.update(camera, saturnSim.sunDirection, saturnSim.moonShadowPositions, {
      instrumentLocked: Boolean(cameraController?.isInstrumentLocked)
    });
  }
  if (starfieldSim) {
    starfieldSim.update(camera, saturnSim.sunDirection, solarLensFlare?.lastVisibility ?? 1);
  }

  if (telemetryController) {
    telemetryController.update(deltaTime);
  }
  if (orbitPathsController && cameraController) {
    orbitPathsController.setActiveTarget(cameraController.currentTarget);
  }

  composer.render();
  labelRenderer.render(scene, camera);

  if (statsController) {
    statsController.update();
  }
}

// Arrancar la aplicación
bootstrapApp();
