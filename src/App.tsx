import React from 'react';
import { GameHUD } from './components/GameHUD';
import { GameModals } from './components/Modals';
import { SandboxPanel } from './components/SandboxPanel';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { TrainEngine } from './game/TrainEngine';
import {
  SaveSlotId,
  getLatestAvailableSave,
  listSaveSlotSummaries,
  loadGameFromSlot,
  saveGameToSlot,
} from './game/saveSystem';
import { ActiveModal, ControlMode, GameHudSnapshot, SaveSlotSummary } from './game/types';

const CONTROL_MODE_STORAGE_KEY = 'metrocell_control_mode';

function detectInitialControlMode(): ControlMode {
  if (typeof window === 'undefined') return 'pc';
  try {
    const saved = window.localStorage.getItem(CONTROL_MODE_STORAGE_KEY);
    if (saved === 'pc' || saved === 'mobile') return saved;
  } catch {
    // ignore storage errors
  }
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || navigator.maxTouchPoints > 0 ? 'mobile' : 'pc';
}

export default function App() {
  const mountRef = React.useRef<HTMLDivElement | null>(null);
  const engineRef = React.useRef<TrainEngine | null>(null);

  const [hud, setHud] = React.useState<GameHudSnapshot | null>(null);
  const [activeModal, setActiveModal] = React.useState<ActiveModal>('none');
  const [cabOpen, setCabOpen] = React.useState(false);
  const [sandboxOpen, setSandboxOpen] = React.useState(false);
  const [controlMode, setControlMode] = React.useState<ControlMode>(detectInitialControlMode);
  const [saveSlots, setSaveSlots] = React.useState<SaveSlotSummary[]>(() =>
    listSaveSlotSummaries(),
  );
  const prevBanditVictoryReadyRef = React.useRef<boolean>(false);
  const prevSandboxUnlockedRef = React.useRef<boolean>(false);
  const prevVictoryPendingRef = React.useRef<boolean>(false);

  const handleChangeControlMode = React.useCallback((mode: ControlMode) => {
    setControlMode(mode);
    try {
      window.localStorage.setItem(CONTROL_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
    if (mode === 'pc') {
      engineRef.current?.clearVirtualInputs();
    }
  }, []);

  const handleVirtualMove = React.useCallback((right: number, forward: number) => {
    engineRef.current?.setVirtualMove(right, forward);
  }, []);

  const handleVirtualAim = React.useCallback((sx: number, sy: number, active: boolean) => {
    engineRef.current?.setVirtualAimVec(sx, sy, active);
  }, []);

  const handleVirtualFire = React.useCallback((firing: boolean) => {
    engineRef.current?.setVirtualFire(firing);
  }, []);

  const refreshSlots = React.useCallback(() => {
    setSaveSlots(listSaveSlotSummaries());
  }, []);

  React.useEffect(() => {
    if (!mountRef.current) return;
    const engine = new TrainEngine(mountRef.current, (snapshot) => {
      setHud(snapshot);
      const banditVictoryReady =
        snapshot.encounter.type === 'bandit_wreck' && !snapshot.encounter.banditCrashing;
      if (snapshot.phase === 'gameover') {
        setActiveModal('gameover');
      } else if (banditVictoryReady && !prevBanditVictoryReadyRef.current) {
        setActiveModal('bandit_victory');
      }
      if (snapshot.victoryPending && !prevVictoryPendingRef.current) {
        setActiveModal('victory');
      }
      if (snapshot.sandboxUnlocked && !prevSandboxUnlockedRef.current) {
        setSandboxOpen(true);
      }
      prevVictoryPendingRef.current = snapshot.victoryPending;
      prevSandboxUnlockedRef.current = snapshot.sandboxUnlocked;
      prevBanditVictoryReadyRef.current = banditVictoryReady;
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global modal & pause hotkeys
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!hud || hud.phase === 'title' || hud.phase === 'gameover') return;

      if (e.code === 'Escape') {
        if (hud.howitzer.aiming) {
          engineRef.current?.toggleHowitzerAiming();
          return;
        }
        if (hud.buildMode.active) {
          engineRef.current?.setBuildMode(false);
          return;
        }
        if (activeModal !== 'none') {
          setActiveModal('none');
          engineRef.current?.setPhase('playing');
        } else if (cabOpen) {
          setCabOpen(false);
        } else {
          refreshSlots();
          setActiveModal('pause');
          engineRef.current?.setPhase('paused');
        }
      } else if (e.code === 'KeyK') {
        if (activeModal === 'none') {
          setCabOpen((prev) => !prev);
        }
      } else if (e.code === 'KeyI' || e.code === 'KeyC') {
        if (activeModal === 'inventory') {
          setActiveModal('none');
        } else if (activeModal === 'none') {
          setActiveModal('inventory');
        }
      } else if (e.code === 'KeyM') {
        if (activeModal === 'map') {
          setActiveModal('none');
        } else if (activeModal === 'none') {
          setActiveModal('map');
        }
      } else if (e.code === 'KeyT') {
        if (hud.encounter.type === 'market') {
          setActiveModal((prev) => (prev === 'market' ? 'none' : 'market'));
        } else if (hud.atStationFort) {
          setActiveModal((prev) => (prev === 'station' ? 'none' : 'station'));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud, activeModal, cabOpen, refreshSlots]);

  const handleOpenModal = React.useCallback(
    (modal: ActiveModal) => {
      if (modal !== 'none') {
        engineRef.current?.clearVirtualInputs();
      }
      if (modal === 'pause') {
        refreshSlots();
        engineRef.current?.setPhase('paused');
      } else if (modal === 'none') {
        engineRef.current?.setPhase('playing');
      }
      setActiveModal(modal);
    },
    [refreshSlots],
  );

  const handleStartNew = React.useCallback(() => {
    setActiveModal('none');
    engineRef.current?.startNewGame();
  }, []);

  const handleContinueLatest = React.useCallback(() => {
    const latest = getLatestAvailableSave();
    if (latest) {
      setActiveModal('none');
      engineRef.current?.loadFromState(latest.state);
    }
  }, []);

  const handleSaveSlot = React.useCallback(
    (slotId: SaveSlotId) => {
      if (!engineRef.current) return;
      saveGameToSlot(slotId, engineRef.current.exportSaveState());
      refreshSlots();
    },
    [refreshSlots],
  );

  const handleLoadSlot = React.useCallback((slotId: SaveSlotId) => {
    const data = loadGameFromSlot(slotId);
    if (data) {
      setActiveModal('none');
      engineRef.current?.loadFromState(data);
    }
  }, []);

  const handleReturnTitle = React.useCallback(() => {
    refreshSlots();
    setActiveModal('none');
    engineRef.current?.setPhase('title');
  }, [refreshSlots]);

  const latestSlot = saveSlots.reduce<SaveSlotSummary | null>((best, s) => {
    if (!s.exists || !s.savedAt) return best;
    if (!best || (best.savedAt || 0) < s.savedAt) return s;
    return best;
  }, null);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0d0f11]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        className={`fixed inset-0 z-0 ${controlMode === 'mobile' ? 'touch-none' : ''}`}
      />

      {/* Title Screen */}
      {hud && hud.phase === 'title' && (
        <TitleScreen
          hasLatestSave={Boolean(latestSlot)}
          latestSummary={latestSlot}
          slots={saveSlots}
          muted={hud.muted}
          controlMode={controlMode}
          onChangeControlMode={handleChangeControlMode}
          onStartNew={handleStartNew}
          onContinueLatest={handleContinueLatest}
          onLoadSlot={handleLoadSlot}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onUnlockSandbox={() => {
            engineRef.current?.unlockSandboxFromTitle();
            setSandboxOpen(true);
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud && (hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          <GameHUD
            hud={hud}
            activeModal={activeModal}
            cabOpen={cabOpen}
            controlMode={controlMode}
            onToggleCab={() => {
              engineRef.current?.clearVirtualInputs();
              setCabOpen((prev) => !prev);
            }}
            onOpenModal={handleOpenModal}
            onSetThrottle={(lvl) => engineRef.current?.setThrottle(lvl)}
            onSetThrottlePct={(pct) => engineRef.current?.setManualThrottlePct(pct)}
            onToggleBrake={() => engineRef.current?.toggleBrake()}
            onToggleHeadlight={() => engineRef.current?.toggleHeadlight()}
            onToggleFloodlights={() => engineRef.current?.toggleFloodlights()}
            onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
            onBlowHorn={() => engineRef.current?.blowHorn()}
            onRefuel={() => engineRef.current?.refuelTrain(10)}
            onRefillWater={() => engineRef.current?.refillEmergencyWater()}
            onEquipWeapon={(id) => engineRef.current?.equipWeapon(id)}
            onUseConsumable={(id) => engineRef.current?.useConsumable(id)}
            onToggleBuildMode={(active, type, tool) => engineRef.current?.setBuildMode(active, type, tool)}
            onSetBuildTool={(tool) => engineRef.current?.setBuildTool(tool)}
            onToggleHowitzer={() => engineRef.current?.toggleHowitzerAiming()}
            onToggleHowitzerShellMode={() => engineRef.current?.toggleHowitzerShellMode()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onToggleTutorial={(dismissed) => engineRef.current?.setTutorialDismissed(dismissed)}
            onToggleBirdsEye={() => engineRef.current?.toggleBirdsEyeView()}
            onRepairBreakdown={() => engineRef.current?.repairBreakdownAction()}
            onToggleRamp={() => engineRef.current?.toggleRamp()}
            onSwapCivVehicle={(carIdx) => engineRef.current?.swapCivilianVehicle(carIdx)}
            onExitVehicle={() => engineRef.current?.exitOrStowActiveVehicle()}
            onRepairVehicle={() => engineRef.current?.repairActiveVehicle()}
            onSalvageDerelict={() => engineRef.current?.attemptCraneSalvageDerelict()}
            sandboxOpen={sandboxOpen}
            onToggleSandboxPanel={() => setSandboxOpen((prev) => !prev)}
          />
          {hud.sandboxUnlocked &&
            sandboxOpen &&
            hud.phase === 'playing' &&
            activeModal === 'none' && (
              <SandboxPanel
                hud={hud}
                onClose={() => setSandboxOpen(false)}
                onToggleSandboxMode={() => engineRef.current?.unlockAndToggleSandbox()}
                onSetGodMode={(enabled) => engineRef.current?.setSandboxGodMode(enabled)}
                onSetInfiniteResources={(enabled) =>
                  engineRef.current?.setSandboxInfiniteResources(enabled)
                }
                onToggleTimeFreeze={() => engineRef.current?.toggleSandboxTimeFreeze()}
                onSetTimePreset={(t) => engineRef.current?.setSandboxTimePreset(t)}
                onSetWeather={(w) => engineRef.current?.setSandboxWeather(w)}
                onSetEra={(era) => engineRef.current?.setSandboxEra(era)}
                onSetBiome={(biome) => engineRef.current?.setSandboxBiome(biome)}
                onAttachCar={(carType) => engineRef.current?.attachNewCar(carType)}
                onSpawn={(kind) => engineRef.current?.sandboxSpawn(kind)}
              />
            )}
          {controlMode === 'mobile' &&
            hud.phase === 'playing' &&
            activeModal === 'none' &&
            !cabOpen && (
              <TouchControls
                flashlightOn={hud.player.flashlightOn}
                nearPrompt={hud.player.nearPrompt}
                buildActive={hud.buildMode.active}
                hasHowitzer={hud.howitzer.hasCar}
                howitzerAiming={hud.howitzer.aiming}
                vehicleActive={Boolean(hud.activeVehicle)}
                vehicleCanFire={Boolean(hud.activeVehicle?.canFire)}
                onMove={handleVirtualMove}
                onAim={handleVirtualAim}
                onFireChange={handleVirtualFire}
                onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
                onToggleHowitzer={() => engineRef.current?.toggleHowitzerAiming()}
                onInteract={() => engineRef.current?.triggerInteract()}
                onRotateCamera={() => engineRef.current?.rotateCamera()}
              />
            )}
        </>
      )}

      {/* Modals */}
      {hud && hud.phase !== 'title' && (
        <GameModals
          activeModal={activeModal}
          hud={hud}
          saveSlots={saveSlots}
          controlMode={controlMode}
          onChangeControlMode={handleChangeControlMode}
          onClose={() => handleOpenModal('none')}
          onEquipWeapon={(id) => engineRef.current?.equipWeapon(id)}
          onUseConsumable={(id) => engineRef.current?.useConsumable(id)}
          onCraft={(recId) => engineRef.current?.craftRecipe(recId)}
          onUpgradeEra={() => engineRef.current?.upgradeEra()}
          onAttachCar={(carType) => engineRef.current?.attachNewCar(carType)}
          onReorderCar={(index, delta) => engineRef.current?.reorderCar(index, delta)}
          onDetachCar={(index) => engineRef.current?.detachCar(index)}
          onCycleTurretMode={(index) => engineRef.current?.cycleBattleCarMode(index)}
          onRepairCarHull={(index) => engineRef.current?.repairCarHull(index)}
          onInstallCowcatcher={() => engineRef.current?.installCowcatcher()}
          onOverhaulEngine={() => engineRef.current?.overhaulEngine()}
          onRepairBreakdown={() => engineRef.current?.repairBreakdownAction()}
          onRefuel={() => engineRef.current?.refuelTrain(10)}
          onAssignRole={(crewId, role) => engineRef.current?.assignCrewRole(crewId, role)}
          onMarketTrade={(offerId) => engineRef.current?.executeMarketTrade(offerId)}
          onRecruitMarket={() => engineRef.current?.recruitFromMarket()}
          onSelectRoute={(nodeId) => engineRef.current?.selectNextRouteNode(nodeId)}
          onStationRepairAll={() => engineRef.current?.repairAllAtStation()}
          onStationRefillWater={() => engineRef.current?.refillWaterAtStation()}
          onStationRechargePower={() => engineRef.current?.rechargeElectricAtStation()}
          onStationTrade={(offerId) => engineRef.current?.executeStationTrade(offerId)}
          onRecruitStation={() => engineRef.current?.recruitFromStation()}
          onResolveBanditWreck={(choice) => {
            engineRef.current?.resolveBanditWreck(choice);
            setActiveModal('none');
          }}
          onContinueEndless={() => {
            engineRef.current?.continueEndlessLoop();
            setActiveModal('none');
          }}
          onDismissVictory={() => {
            engineRef.current?.dismissVictoryDebrief();
            setActiveModal('none');
          }}
          onSaveSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onRestart={handleStartNew}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </div>
  );
}
