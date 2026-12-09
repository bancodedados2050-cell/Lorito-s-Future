import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { AdminLoginGate } from './components/AdminLoginGate';
import { AdminPanel } from './components/AdminPanel';
import { AndroidInstallModal } from './components/AndroidInstallModal';
import { CustomerAccountModal } from './components/CustomerAccountModal';
import { GameCanvas } from './components/GameCanvas';
import {
  CommandStrip,
  HangarView,
  MainMenuView,
  MissionsView,
  ShipsView,
  WorldsView,
} from './components/HubViews';
import { PixCheckoutModal } from './components/PixCheckoutModal';
import { ResultsScreen } from './components/ResultsScreen';
import { TitleScreen } from './components/TitleScreen';
import { TopBar } from './components/TopBar';
import { MISSIONS, SHIPS, WORLDS } from './data/gameData';
import { auth, resolveGoogleRedirectCompat, signInWithGoogleCompat } from './firebase';
import { ensureCustomerProfile } from './services/platformService';
import {
  GameScreen,
  MissionConfig,
  MissionResult,
  PlayerSaveData,
  ShipId,
  UpgradeKey,
  WorldConfig,
  WorldId,
} from './types/game';
import { AdminUser, CustomerProfile } from './types/platform';
import { sound } from './utils/sound';
import { ensurePlayerShipLoaded } from './utils/shipSprite';
import {
  getNextWorldId,
  isMissionUnlocked,
  isWorldAccessible,
  loadSaveData,
  persistSaveData,
  resetSaveData,
} from './utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Erro inesperado na aplicação.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#040814] text-slate-100 flex items-center justify-center p-6">
          <div className="holo-panel rounded-2xl max-w-md w-full p-6 flex flex-col gap-4 border-red-500/40">
            <h1 className="font-display text-xl font-bold text-red-400">
              Falha de Execução Detectada
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Ocorreu um erro ao carregar os dados da plataforma. Recarregue a página para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Recarregar Aplicação
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function checkIsAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');
}

function LoritosFutureApp() {
  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [activeMission, setActiveMission] = useState<MissionConfig>(MISSIONS[0]);
  const [missionRunId, setMissionRunId] = useState(0);
  const [lastResult, setLastResult] = useState<MissionResult | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => checkIsAdminPath());
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  const [payTargetWorld, setPayTargetWorld] = useState<WorldConfig | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const paidUnlockedWorlds = customerProfile?.unlockedPaidWorlds ?? [];

  useEffect(() => {
    ensurePlayerShipLoaded();
  }, []);

  useEffect(() => {
    sound.enabled = save.soundEnabled;
    persistSaveData(save);
  }, [save]);

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(checkIsAdminPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    void resolveGoogleRedirectCompat();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setCustomerProfile(null);
        setAdminUser(null);
        return;
      }

      setAdminUser((prev) => (prev && prev.uid === user.uid ? prev : null));

      if (user.emailVerified) {
        try {
          const profile = await ensureCustomerProfile();
          setCustomerProfile(profile);
        } catch {
          // Customer profile sync failure should not crash offline gameplay
        }
      }
    });

    return () => unsub();
  }, []);

  const navigateToAdmin = useCallback(() => {
    if (typeof window !== 'undefined' && !checkIsAdminPath()) {
      window.history.pushState({}, '', '/admin');
    }
    setIsAdminRoute(true);
  }, []);

  const exitAdminRoute = useCallback(() => {
    if (typeof window !== 'undefined' && checkIsAdminPath()) {
      window.history.pushState({}, '', '/');
    }
    setIsAdminRoute(false);
    setAdminUser(null);
  }, []);

  const handleCustomerLogin = useCallback(async () => {
    const res = await signInWithGoogleCompat();
    if (res?.user && res.user.emailVerified) {
      const profile = await ensureCustomerProfile();
      setCustomerProfile(profile);
    }
  }, []);

  const handleCustomerLogout = useCallback(async () => {
    await signOut(auth);
    setCustomerProfile(null);
    setAdminUser(null);
    setAccountModalOpen(false);
  }, []);

  const handleRefreshCustomer = useCallback(async () => {
    const current = auth.currentUser;
    if (current && current.emailVerified) {
      const profile = await ensureCustomerProfile();
      setCustomerProfile(profile);
    }
  }, []);

  const handleToggleSound = useCallback(() => {
    setSave((prev) => {
      const next = !prev.soundEnabled;
      sound.enabled = next;
      if (next) sound.playClick();
      return { ...prev, soundEnabled: next };
    });
  }, []);

  const handleToggleAutoFire = useCallback((nextAutoFire: boolean) => {
    setSave((prev) => ({ ...prev, autoFire: nextAutoFire }));
  }, []);

  const handleLaunchMission = useCallback(
    (mission: MissionConfig) => {
      const world = WORLDS.find((w) => w.id === mission.worldId);
      if (!isWorldAccessible(mission.worldId, save, paidUnlockedWorlds)) {
        if (world && world.accessMode === 'paid') {
          setPayTargetWorld(world);
        } else {
          setScreen('WORLDS');
        }
        return;
      }
      setActiveMission(mission);
      setMissionRunId((n) => n + 1);
      setSave((prev) => ({ ...prev, selectedWorldId: mission.worldId }));
      setScreen('PLAYING');
    },
    [save, paidUnlockedWorlds]
  );

  const handleQuickPlay = useCallback(() => {
    const selectedAccessible = isWorldAccessible(save.selectedWorldId, save, paidUnlockedWorlds);
    const worldMissions = MISSIONS.filter((m) => m.worldId === save.selectedWorldId);
    const nextInSelected = selectedAccessible
      ? worldMissions.find(
          (m) => isMissionUnlocked(m.id, save, paidUnlockedWorlds) && !save.completedMissions[m.id]
        )
      : undefined;

    const nextAnyAccessible = MISSIONS.find(
      (m) => isMissionUnlocked(m.id, save, paidUnlockedWorlds) && !save.completedMissions[m.id]
    );

    if (!nextInSelected && !nextAnyAccessible) {
      const nextLockedPaidWorld = WORLDS.find(
        (w) => w.accessMode === 'paid' && !isWorldAccessible(w.id, save, paidUnlockedWorlds)
      );
      if (nextLockedPaidWorld) {
        setPayTargetWorld(nextLockedPaidWorld);
        return;
      }
    }

    const fallbackWorld =
      WORLDS.filter((w) => isWorldAccessible(w.id, save, paidUnlockedWorlds)).slice(-1)[0] ??
      WORLDS[0];

    const target =
      nextInSelected ??
      nextAnyAccessible ??
      (selectedAccessible ? worldMissions[0] : MISSIONS.find((m) => m.worldId === fallbackWorld.id)) ??
      MISSIONS[0];

    handleLaunchMission(target);
  }, [save, paidUnlockedWorlds, handleLaunchMission]);

  const handleFinishMission = useCallback((result: MissionResult) => {
    setLastResult(result);
    setSave((prev) => {
      const nextCompleted = { ...prev.completedMissions };
      let nextUnlockedWorlds = [...prev.unlockedWorlds];
      let nextSelectedWorld = prev.selectedWorldId;

      if (result.victory) {
        const prevRecord = nextCompleted[result.mission.id];
        nextCompleted[result.mission.id] = {
          missionId: result.mission.id,
          bestScore: Math.max(prevRecord?.bestScore ?? 0, result.score),
          stars: Math.max(prevRecord?.stars ?? 0, result.starsEarned),
          completedAt: new Date().toISOString(),
          shipUsed: result.ship.id,
        };

        // Phases 1 to 5 (missions 1-15) unlock sequentially upon clearing the previous sector's boss.
        // Phases 6+ (accessMode === 'paid', mission 16+) are NEVER unlocked locally without validated Pix payment.
        if (result.mission.type === 'boss') {
          const nextWorldId = getNextWorldId(result.mission.worldId);
          const nextWorldObj = WORLDS.find((w) => w.id === nextWorldId);
          if (nextWorldId && nextWorldObj?.accessMode === 'progression') {
            if (!nextUnlockedWorlds.includes(nextWorldId)) {
              nextUnlockedWorlds = [...nextUnlockedWorlds, nextWorldId];
            }
            nextSelectedWorld = nextWorldId;
          }
        }
      }

      return {
        ...prev,
        energyCoins: prev.energyCoins + result.rewardEarned,
        highScore: Math.max(prev.highScore, result.score),
        totalScore: prev.totalScore + result.score,
        totalKills: prev.totalKills + result.enemiesDestroyed,
        completedMissions: nextCompleted,
        unlockedWorlds: nextUnlockedWorlds,
        selectedWorldId: nextSelectedWorld,
      };
    });
    setScreen('RESULTS');
  }, []);

  const handleSelectWorld = useCallback((worldId: WorldId) => {
    setSave((prev) => ({ ...prev, selectedWorldId: worldId }));
  }, []);

  const handleSelectShip = useCallback((shipId: ShipId) => {
    setSave((prev) => ({ ...prev, selectedShipId: shipId }));
  }, []);

  const handleUnlockShip = useCallback((shipId: ShipId, cost: number) => {
    setSave((prev) => {
      if (prev.unlockedShips.includes(shipId) || prev.energyCoins < cost) return prev;
      return {
        ...prev,
        energyCoins: prev.energyCoins - cost,
        unlockedShips: [...prev.unlockedShips, shipId],
        selectedShipId: shipId,
      };
    });
  }, []);

  const handleUpgrade = useCallback((key: UpgradeKey, cost: number) => {
    setSave((prev) => {
      const current = prev.upgrades[key];
      if (current >= 6 || prev.energyCoins < cost) return prev;
      return {
        ...prev,
        energyCoins: prev.energyCoins - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: current + 1,
        },
      };
    });
  }, []);

  const handleGoToPhaseOne = useCallback(() => {
    const firstMission = MISSIONS[0];
    setActiveMission(firstMission);
    setMissionRunId((n) => n + 1);
    setSave((prev) => ({ ...prev, selectedWorldId: firstMission.worldId }));
    setScreen('PLAYING');
  }, []);

  const handleResetProgress = useCallback((launchPhaseOne = false) => {
    const fresh = resetSaveData();
    setSave(fresh);
    setLastResult(null);
    setActiveMission(MISSIONS[0]);
    setMissionRunId((n) => n + 1);
    setScreen(launchPhaseOne ? 'PLAYING' : 'MENU');
  }, []);

  // Completely isolated /admin route separated from player/customer UI
  if (isAdminRoute) {
    if (!adminUser) {
      return (
        <AdminLoginGate
          user={firebaseUser}
          authReady={authReady}
          onAdminAuthenticated={setAdminUser}
          onExitAdmin={exitAdminRoute}
        />
      );
    }
    return <AdminPanel admin={adminUser} onExitAdmin={exitAdminRoute} />;
  }

  const activeShip = SHIPS.find((s) => s.id === save.selectedShipId) ?? SHIPS[0];
  const activeWorld = WORLDS.find((w) => w.id === activeMission.worldId) ?? WORLDS[0];

  if (screen === 'TITLE') {
    return (
      <>
        <TitleScreen
          save={save}
          firebaseUser={firebaseUser}
          onEnterCommand={() => setScreen('MENU')}
          onQuickPlay={handleQuickPlay}
          onOpenInstall={() => setInstallModalOpen(true)}
          onOpenAccount={() => setAccountModalOpen(true)}
          onOpenAdminRoute={navigateToAdmin}
          onToggleSound={handleToggleSound}
        />
        <AndroidInstallModal open={installModalOpen} onClose={() => setInstallModalOpen(false)} />
        <PixCheckoutModal
          open={Boolean(payTargetWorld)}
          world={payTargetWorld}
          user={firebaseUser}
          onRequireLogin={handleCustomerLogin}
          onRefreshCustomer={handleRefreshCustomer}
          onClose={() => setPayTargetWorld(null)}
        />
        <CustomerAccountModal
          open={accountModalOpen}
          user={firebaseUser}
          customerProfile={customerProfile}
          onLogin={handleCustomerLogin}
          onLogout={handleCustomerLogout}
          onClose={() => setAccountModalOpen(false)}
        />
      </>
    );
  }

  if (screen === 'PLAYING') {
    return (
      <GameCanvas
        key={`${activeMission.id}-${missionRunId}`}
        mission={activeMission}
        world={activeWorld}
        ship={activeShip}
        upgrades={save.upgrades}
        highScore={save.highScore}
        soundEnabled={save.soundEnabled}
        autoFireInitial={save.autoFire}
        onToggleSound={handleToggleSound}
        onToggleAutoFire={handleToggleAutoFire}
        onFinishMission={handleFinishMission}
        onAbortMission={() => setScreen('MENU')}
        onGoPhaseOne={handleGoToPhaseOne}
        onResetToPhaseOne={() => handleResetProgress(true)}
      />
    );
  }

  if (screen === 'RESULTS' && lastResult) {
    return (
      <>
        <ResultsScreen
          result={lastResult}
          save={save}
          paidUnlockedWorlds={paidUnlockedWorlds}
          onReplay={() => handleLaunchMission(lastResult.mission)}
          onNextMission={(nextId) => {
            const m = MISSIONS.find((x) => x.id === nextId);
            if (!m) {
              setScreen('MISSIONS');
              return;
            }
            const nextWorld = WORLDS.find((w) => w.id === m.worldId);
            if (!isWorldAccessible(m.worldId, save, paidUnlockedWorlds)) {
              if (nextWorld && nextWorld.accessMode === 'paid') {
                setPayTargetWorld(nextWorld);
              } else {
                setScreen('WORLDS');
              }
              return;
            }
            handleLaunchMission(m);
          }}
          onRequestPayWorld={(w) => setPayTargetWorld(w)}
          onGoHangar={() => setScreen('HANGAR')}
          onGoMenu={() => setScreen('MENU')}
          onGoPhaseOne={handleGoToPhaseOne}
          onResetToPhaseOne={() => handleResetProgress(true)}
        />
        <PixCheckoutModal
          open={Boolean(payTargetWorld)}
          world={payTargetWorld}
          user={firebaseUser}
          onRequireLogin={handleCustomerLogin}
          onRefreshCustomer={handleRefreshCustomer}
          onClose={() => setPayTargetWorld(null)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#040814] space-grid-bg text-slate-100 flex flex-col">
      <TopBar currentScreen={screen} onNavigate={setScreen} onQuickPlay={handleQuickPlay} />

      <CommandStrip
        save={save}
        firebaseUser={firebaseUser}
        onToggleSound={handleToggleSound}
        onOpenInstall={() => setInstallModalOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
      />

      <main className="flex-1 pb-10">
        {screen === 'MENU' && (
          <MainMenuView
            save={save}
            paidUnlockedWorlds={paidUnlockedWorlds}
            onNavigate={setScreen}
            onLaunchMission={handleLaunchMission}
            onRequestPayWorld={(w) => setPayTargetWorld(w)}
            onOpenAdminRoute={navigateToAdmin}
            onGoPhaseOne={handleGoToPhaseOne}
            onResetProgress={handleResetProgress}
          />
        )}
        {screen === 'WORLDS' && (
          <WorldsView
            save={save}
            paidUnlockedWorlds={paidUnlockedWorlds}
            onSelectWorld={handleSelectWorld}
            onRequestPayWorld={(w) => setPayTargetWorld(w)}
            onGoMissions={() => setScreen('MISSIONS')}
            onGoPhaseOne={handleGoToPhaseOne}
            onResetToPhaseOne={() => handleResetProgress(true)}
          />
        )}
        {screen === 'MISSIONS' && (
          <MissionsView
            save={save}
            paidUnlockedWorlds={paidUnlockedWorlds}
            onSelectWorld={handleSelectWorld}
            onLaunchMission={handleLaunchMission}
            onRequestPayWorld={(w) => setPayTargetWorld(w)}
            onGoPhaseOne={handleGoToPhaseOne}
            onResetToPhaseOne={() => handleResetProgress(true)}
          />
        )}
        {screen === 'SHIPS' && (
          <ShipsView
            save={save}
            onSelectShip={handleSelectShip}
            onUnlockShip={handleUnlockShip}
          />
        )}
        {screen === 'HANGAR' && <HangarView save={save} onUpgrade={handleUpgrade} />}
      </main>

      <AndroidInstallModal open={installModalOpen} onClose={() => setInstallModalOpen(false)} />

      <PixCheckoutModal
        open={Boolean(payTargetWorld)}
        world={payTargetWorld}
        user={firebaseUser}
        onRequireLogin={handleCustomerLogin}
        onRefreshCustomer={handleRefreshCustomer}
        onClose={() => setPayTargetWorld(null)}
      />

      <CustomerAccountModal
        open={accountModalOpen}
        user={firebaseUser}
        customerProfile={customerProfile}
        onLogin={handleCustomerLogin}
        onLogout={handleCustomerLogout}
        onClose={() => setAccountModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <LoritosFutureApp />
    </AppErrorBoundary>
  );
}
