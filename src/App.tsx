import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Eye, LogIn, LogOut, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { BracketLines } from './components/BracketLines';
import { BracketModal, type ActiveModal, type LoginResult } from './components/BracketModal';
import { ChampionCard } from './components/ChampionCard';
import { CosmicBackground } from './components/CosmicBackground';
import { DiscordBanner } from './components/DiscordBanner';
import { LivePreviewDock } from './components/LivePreviewDock';
import { LiveStreamModal } from './components/LiveStreamModal';
import { MatchCard } from './components/MatchCard';
import { OpeningScreen } from './components/OpeningScreen';
import { useMatchScreenShare } from './hooks/useMatchScreenShare';
import {
  ADMIN_AUTH_EMAIL,
  ADMIN_LOCK_DOC_ID,
  ADMIN_LOCK_PATH,
  auth,
  BRACKET_COLLECTION,
  BRACKET_DOC_ID,
  BRACKET_PATH,
  CONFIG_COLLECTION,
  db,
  handleFirestoreError,
  isUserAuthorizedAdmin,
  OperationType,
} from './firebase/client';
import {
  countCompletedMatches,
  createInitialBracketState,
  normalizeBracketData,
  STAGE_PAIRINGS,
  STAGES_META,
  toggleMatchWinner,
  TOTAL_TOURNAMENT_MATCHES,
  updateDiscordUrl,
  updateMatchFormat,
  updateMatchSchedule,
  updateMatchScore,
  updateTeamName,
  type BracketData,
  type ScheduleStageKey,
} from './utils/bracketRules';

const ZOOM_STORAGE_KEY = 'asaw_zoom_v3';
const ZOOM_OPTIONS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 140];

function getFirebaseAuthCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

export default function App() {
  const [showOpening, setShowOpening] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    } catch {
      // ignore URL parsing error
    }
    return true;
  });

  const [data, setData] = useState<BracketData>(() => createInitialBracketState());
  const [authStatus, setAuthStatus] = useState<'configured' | 'needs_setup'>('configured');
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authLoading, setAuthLoading] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [liveModalMatch, setLiveModalMatch] = useState<{
    stage: ScheduleStageKey;
    index: number;
    slots: number[];
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isAdmin = isUserAuthorizedAdmin(currentUser);

  const [fitOn, setFitOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ZOOM_STORAGE_KEY);
      if (saved !== null && Number(saved) >= 20 && Number(saved) <= 140) return false;
    } catch {
      // ignore storage failure
    }
    return true;
  });

  const [zoom, setZoomState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(ZOOM_STORAGE_KEY);
      if (saved !== null && Number(saved) >= 20 && Number(saved) <= 140) {
        return Number(saved);
      }
    } catch {
      // ignore storage failure
    }
    return 100;
  });

  const scrollRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bracketRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2800);
  }, []);

  const {
    streams,
    localStreams,
    remoteStreams,
    viewerConnStatus,
    viewerCounts,
    startScreenShare,
    stopScreenShare,
    stopAllScreenShares,
  } = useMatchScreenShare({
    isAdmin,
    user: currentUser,
    onToast: showToast,
  });

  const liveCount = Object.values(streams).filter((s) => s.isLive).length;
  const hasLiveStreams = liveCount > 0 || Object.keys(localStreams).length > 0;

  const refreshAuthLockStatus = useCallback(async () => {
    try {
      const snap = await getDocFromServer(doc(db, CONFIG_COLLECTION, ADMIN_LOCK_DOC_ID));
      setAuthStatus(snap.exists() ? 'configured' : 'needs_setup');
    } catch {
      // keep current state on transient network failure
    }
  }, []);

  // Track Firebase Auth session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe live to Firestore bracket state + check admin lock status
  useEffect(() => {
    let active = true;
    void refreshAuthLockStatus();

    const bracketRefDoc = doc(db, BRACKET_COLLECTION, BRACKET_DOC_ID);
    const unsubscribe = onSnapshot(
      bracketRefDoc,
      (snapshot) => {
        if (!active) return;
        if (snapshot.exists()) {
          setData(normalizeBracketData(snapshot.data()));
        }
      },
      (error) => {
        if (active) {
          showToast('Gagal memuat data terbaru dari Firestore.');
        }
        handleFirestoreError(error, OperationType.GET, BRACKET_PATH);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshAuthLockStatus, showToast]);

  // Keep admin lock status synced whenever login modal opens
  useEffect(() => {
    if (modal?.type === 'login') {
      void refreshAuthLockStatus();
    }
  }, [modal, refreshAuthLockStatus]);

  const persistBracket = useCallback(
    async (nextRaw: BracketData, successMessage = 'Perubahan tersimpan untuk semua pengunjung') => {
      const user = auth.currentUser;
      if (!isUserAuthorizedAdmin(user) || !user) {
        showToast('Silakan masuk sebagai admin terlebih dahulu.');
        setModal({ type: 'login' });
        return;
      }

      const cleanPayload = normalizeBracketData(nextRaw);
      const prevData = data;
      setData(cleanPayload);
      setSaving(true);
      try {
        await setDoc(doc(db, BRACKET_COLLECTION, BRACKET_DOC_ID), {
          tournamentTitle: cleanPayload.tournamentTitle,
          discordUrl: cleanPayload.discordUrl,
          teams: cleanPayload.teams.map((t) => ({ seed: t.seed, name: t.name })),
          r12Winners: cleanPayload.r12Winners,
          r6Winners: cleanPayload.r6Winners,
          sfWinners: cleanPayload.sfWinners,
          thirdWinners: cleanPayload.thirdWinners,
          llWinners: cleanPayload.llWinners,
          fmts: cleanPayload.fmts,
          scores: cleanPayload.scores,
          champion: cleanPayload.champion,
          schedules: cleanPayload.schedules,
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        });
        showToast(successMessage);
      } catch (error) {
        setData(prevData);
        showToast('Gagal menyimpan perubahan ke server. Periksa koneksi atau izin admin.');
        handleFirestoreError(error, OperationType.WRITE, BRACKET_PATH);
      } finally {
        setSaving(false);
      }
    },
    [data, showToast]
  );

  // Zoom computation
  const applyFitZoom = useCallback(() => {
    const sc = scrollRef.current;
    const st = stageRef.current;
    const br = bracketRef.current;
    if (!sc || !st || !br) return 100;

    br.style.minHeight = '';
    (st.style as CSSStyleDeclaration & { zoom: string }).zoom = '1';
    const h = Math.max(st.offsetHeight, st.scrollHeight, 650);
    const w = Math.max(br.scrollWidth, 1581);
    const top = sc.getBoundingClientRect().top + window.scrollY;
    const reserveBottom = hasLiveStreams ? 225 : 56;
    const availH = Math.max(240, window.innerHeight - top - reserveBottom);
    const availW = Math.max(280, sc.clientWidth - 20);
    const computed = Math.floor(
      Math.max(20, Math.min(140, (availW / w) * 100, (availH / h) * 100))
    );
    return computed;
  }, [hasLiveStreams]);

  const updateZoom = useCallback(
    (target: number) => {
      if (showOpening) return;
      const shouldFit = target === 0;
      const nextZoom = shouldFit
        ? applyFitZoom()
        : Math.max(20, Math.min(140, Math.round(target)));
      setFitOn(shouldFit);
      setZoomState(nextZoom);

      const st = stageRef.current;
      const sc = scrollRef.current;
      const br = bracketRef.current;
      if (st && sc && br) {
        (st.style as CSSStyleDeclaration & { zoom: string }).zoom = String(nextZoom / 100);
        const top = sc.getBoundingClientRect().top + window.scrollY;
        const reserveBottom = hasLiveStreams ? 230 : 60;
        const availH = Math.max(0, window.innerHeight - top - reserveBottom);
        br.style.minHeight = `${availH / (nextZoom / 100)}px`;
      }

      try {
        if (shouldFit) localStorage.removeItem(ZOOM_STORAGE_KEY);
        else localStorage.setItem(ZOOM_STORAGE_KEY, String(nextZoom));
      } catch {
        // ignore storage failure
      }
    },
    [applyFitZoom, hasLiveStreams, showOpening]
  );

  useEffect(() => {
    if (showOpening) return;
    const runFit = () => {
      if (fitOn) updateZoom(0);
      else updateZoom(zoom);
    };
    const raf = requestAnimationFrame(runFit);
    void document.fonts?.ready.then(() => {
      requestAnimationFrame(runFit);
    });
    window.addEventListener('resize', runFit);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', runFit);
    };
  }, [fitOn, showOpening, updateZoom, zoom]);

  const ensureAdminLockClaimed = async (user: User) => {
    const lockRef = doc(db, CONFIG_COLLECTION, ADMIN_LOCK_DOC_ID);
    try {
      const snap = await getDocFromServer(lockRef);
      if (!snap.exists()) {
        await setDoc(lockRef, {
          claimed: true,
          claimedBy: user.uid,
          claimedAt: serverTimestamp(),
        });
      }
      setAuthStatus('configured');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, ADMIN_LOCK_PATH);
      }
    }
  };

  const handlePasswordLogin = async (rawPassword: string): Promise<LoginResult> => {
    setAuthLoading(true);
    try {
      let signedInUser: User;
      if (authStatus === 'needs_setup') {
        try {
          const cred = await createUserWithEmailAndPassword(auth, ADMIN_AUTH_EMAIL, rawPassword);
          signedInUser = cred.user;
        } catch (err) {
          if (getFirebaseAuthCode(err) === 'auth/email-already-in-use') {
            setAuthStatus('configured');
            const cred = await signInWithEmailAndPassword(auth, ADMIN_AUTH_EMAIL, rawPassword);
            signedInUser = cred.user;
          } else {
            throw err;
          }
        }
        await ensureAdminLockClaimed(signedInUser);
      } else {
        const cred = await signInWithEmailAndPassword(auth, ADMIN_AUTH_EMAIL, rawPassword);
        signedInUser = cred.user;
      }

      setCurrentUser(signedInUser);
      setAuthStatus('configured');
      setShowOpening(false);
      showToast('Mode Admin Aktif');
      return { status: 'success' };
    } catch (error) {
      const code = getFirebaseAuthCode(error);
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        return { status: 'error', message: 'Password salah. Silakan coba lagi.' };
      }
      if (code === 'auth/weak-password') {
        return { status: 'error', message: 'Password minimal 6 karakter.' };
      }
      if (code === 'auth/too-many-requests') {
        return {
          status: 'error',
          message: 'Terlalu banyak percobaan salah. Tunggu sebentar lalu coba lagi.',
        };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          status: 'error',
          message: 'Login password belum diaktifkan di Firebase Auth Console.',
        };
      }
      return {
        status: 'error',
        message: 'Tidak dapat terhubung ke layanan login. Coba lagi.',
      };
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await stopAllScreenShares();
    await signOut(auth);
    setCurrentUser(null);
    setModal(null);
    showToast('Keluar dari Mode Admin');
  };

  const completedMatches = countCompletedMatches(data);
  const progressPct = (completedMatches / TOTAL_TOURNAMENT_MATCHES) * 100;
  const liveSignature = Object.entries(streams)
    .filter(([, s]) => s.isLive)
    .map(([k]) => k)
    .sort()
    .join(',');

  return (
    <div className="min-h-screen relative text-[#ecebff]">
      <CosmicBackground championSeed={data.champion} />

      {showOpening ? (
        <OpeningScreen
          data={data}
          isAdmin={isAdmin}
          liveCount={liveCount}
          onEnterBracket={() => setShowOpening(false)}
          onOpenAdminLogin={() => setModal({ type: 'login' })}
        />
      ) : (
        <>
          <DiscordBanner
            discordUrl={data.discordUrl}
            isAdmin={isAdmin}
            onEditDiscord={() => setModal({ type: 'discord', currentUrl: data.discordUrl })}
            onMissingDiscord={() => showToast('Link Discord belum dipasang admin.')}
          />

          <div className="relative max-w-[1800px] mx-auto px-3.5 pb-7">
            <header className="flex flex-wrap items-center justify-between gap-3 pt-5 pb-2">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <h1 className="bracket-title">{data.tournamentTitle}</h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 ${
                    isAdmin
                      ? 'text-emerald-400 border-emerald-400/40 bg-emerald-400/10'
                      : 'text-[#9591bd] border-white/15 bg-white/5'
                  }`}
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isAdmin ? 'Mode Admin Aktif' : 'Mode Lihat Saja'}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOpening(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-[#ecebff] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Pembukaan</span>
                </button>

                {/* Zoom Controls */}
                <div className="inline-flex items-center gap-1 p-1 rounded-[14px] border border-white/15 bg-white/5">
                  <button
                    type="button"
                    onClick={() => updateZoom(zoom - 10)}
                    aria-label="Perkecil zoom"
                    className="text-xs font-bold px-2.5 py-1 rounded-[9px] border border-white/15 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => updateZoom(0)}
                    title="Pas layar"
                    className="text-xs font-bold px-2.5 py-1 rounded-[9px] border border-white/15 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer font-tabular whitespace-nowrap shrink-0"
                  >
                    {fitOn ? 'Pas' : `${zoom}%`}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateZoom(zoom + 10)}
                    aria-label="Perbesar zoom"
                    className="text-xs font-bold px-2.5 py-1 rounded-[9px] border border-white/15 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    +
                  </button>
                  <select
                    aria-label="Pilih zoom"
                    value={fitOn ? 0 : ZOOM_OPTIONS.includes(zoom) ? zoom : 0}
                    onChange={(e) => updateZoom(Number(e.target.value))}
                    className="text-xs px-2 py-1 rounded-[9px] border border-white/15 bg-[#1a1636] text-[#ecebff] font-tabular cursor-pointer"
                  >
                    <option value={0}>Pas layar</option>
                    {ZOOM_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}%
                      </option>
                    ))}
                  </select>
                </div>

                {!isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setModal({ type: 'login' })}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-gradient-to-br from-[#4f7bff] to-[#8b5cf6] hover:brightness-110 text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Login Admin</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Logout Admin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'reset' })}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-rose-400/40 bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Bracket</span>
                    </button>
                  </>
                )}
              </div>
            </header>

            {/* Progress Bar */}
            <div className="flex items-center gap-2.5 text-xs text-[#9591bd]">
              <span className="font-tabular whitespace-nowrap">
                {completedMatches}/{TOTAL_TOURNAMENT_MATCHES} match selesai
              </span>
              <div className="flex-1 max-w-[240px] h-1.5 rounded-full bg-white/10 overflow-hidden">
                <b
                  className="block h-full transition-all duration-500"
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, #38bdf8, #a78bfa, #f472b6, #fbbf24)',
                  }}
                />
              </div>
              {saving && <span className="text-sky-300 text-[11px]">Menyimpan…</span>}
            </div>

            {/* Scrollable Tournament Bracket */}
            <main ref={scrollRef} className="overflow-x-auto pt-4 px-2 pb-6 snap-x">
              <div ref={stageRef} id="stage">
                <div ref={bracketRef} id="bracket" className="bracket-grid">
                  <BracketLines
                    bracketRef={bracketRef}
                    data={data}
                    zoom={zoom}
                    liveSignature={liveSignature}
                  />

                  {STAGES_META.map((stage, stageIdx) => {
                    const bodyPaddingClass =
                      stage.key === 'r12'
                        ? 'justify-between'
                        : stage.key === 'r6'
                        ? 'justify-around py-4'
                        : stage.key === 'sf'
                        ? 'justify-around py-8'
                        : 'justify-center py-8';

                    const llMatchProps =
                      stage.key === 'sf'
                        ? { index: 0, slots: [0, 1] }
                        : stage.key === 'final'
                        ? { index: 1, slots: [2, 3] }
                        : null;

                    return (
                      <section
                        key={stage.key}
                        className="stage-col flex flex-col min-w-0 snap-start"
                        style={
                          {
                            '--c': stage.color,
                            '--d': `${(4.2 - stageIdx * 0.6).toFixed(1)}s`,
                          } as React.CSSProperties
                        }
                      >
                        <div className="flex justify-between items-end mb-3 px-1 gap-2">
                          <div>
                            <h2 className="stage-pill">{stage.title}</h2>
                            <small className="text-[#9591bd] text-[11px] block mt-1">
                              {stage.subtitle}
                            </small>
                          </div>
                          <div className="aura-power">
                            <span className="whitespace-nowrap">{stage.auraName}</span>
                            <span className="aura-dots" aria-hidden="true">
                              {Array.from({ length: 5 }, (_, idx) => (
                                <i key={idx} className={idx < stage.auraLevel ? 'on' : ''} />
                              ))}
                            </span>
                          </div>
                        </div>

                        <div className={`flex-1 flex flex-col gap-3.5 ${bodyPaddingClass}`}>
                          {STAGE_PAIRINGS[stage.key].map((pair, idx) => {
                            const matchKey = `${stage.key}-${idx}`;
                            return (
                              <MatchCard
                                key={matchKey}
                                data={data}
                                stage={stage.key}
                                index={idx}
                                slots={pair}
                                isAdmin={isAdmin}
                                streamState={streams[matchKey]}
                                localStream={localStreams[matchKey] || null}
                                viewerCount={viewerCounts[matchKey] || 0}
                                onOpenStream={(s, i, sl) =>
                                  setLiveModalMatch({ stage: s, index: i, slots: sl })
                                }
                                onStopShare={(k) => {
                                  void stopScreenShare(k);
                                }}
                                onPickWinner={(s, i, seed) => {
                                  void persistBracket(toggleMatchWinner(data, s, i, seed));
                                }}
                                onEditTeam={(seed) => {
                                  const t = data.teams.find((x) => x.seed === seed);
                                  if (t) setModal({ type: 'team', seed, currentName: t.name });
                                }}
                                onEditFormat={(s, i) => {
                                  setModal({
                                    type: 'fmt',
                                    stage: s,
                                    index: i,
                                    currentFmt: data.fmts[`${s}-${i}`] || 'BO1',
                                  });
                                }}
                                onEditScore={(s, i) => {
                                  setModal({
                                    type: 'score',
                                    stage: s,
                                    index: i,
                                    currentFmt: data.fmts[`${s}-${i}`] || 'BO1',
                                    currentScore: data.scores[`${s}-${i}`] || '',
                                  });
                                }}
                                onEditSchedule={(s, i, title) => {
                                  setModal({
                                    type: 'sch',
                                    stage: s,
                                    index: i,
                                    title,
                                    currentSchedule: data.schedules[s]?.[i] || '',
                                  });
                                }}
                              />
                            );
                          })}
                        </div>

                        {llMatchProps && (
                          <MatchCard
                            data={data}
                            stage="ll"
                            index={llMatchProps.index}
                            slots={llMatchProps.slots}
                            isAdmin={isAdmin}
                            streamState={streams[`ll-${llMatchProps.index}`]}
                            localStream={localStreams[`ll-${llMatchProps.index}`] || null}
                            viewerCount={viewerCounts[`ll-${llMatchProps.index}`] || 0}
                            onOpenStream={(s, i, sl) =>
                              setLiveModalMatch({ stage: s, index: i, slots: sl })
                            }
                            onStopShare={(k) => {
                              void stopScreenShare(k);
                            }}
                            customStyle={{ '--c': '#fb7185', marginTop: 28 } as React.CSSProperties}
                            onPickWinner={(s, i, seed) => {
                              void persistBracket(toggleMatchWinner(data, s, i, seed));
                            }}
                            onEditTeam={(seed) => {
                              const t = data.teams.find((x) => x.seed === seed);
                              if (t) setModal({ type: 'team', seed, currentName: t.name });
                            }}
                            onEditFormat={(s, i) => {
                              setModal({
                                type: 'fmt',
                                stage: s,
                                index: i,
                                currentFmt: data.fmts[`${s}-${i}`] || 'BO1',
                              });
                            }}
                            onEditScore={(s, i) => {
                              setModal({
                                type: 'score',
                                stage: s,
                                index: i,
                                currentFmt: data.fmts[`${s}-${i}`] || 'BO1',
                                currentScore: data.scores[`${s}-${i}`] || '',
                              });
                            }}
                            onEditSchedule={(s, i, title) => {
                              setModal({
                                type: 'sch',
                                stage: s,
                                index: i,
                                title,
                                currentSchedule: data.schedules[s]?.[i] || '',
                              });
                            }}
                          />
                        )}
                      </section>
                    );
                  })}

                  <ChampionCard data={data} />
                </div>
              </div>
            </main>

            <LivePreviewDock
              data={data}
              streams={streams}
              localStreams={localStreams}
              remoteStreams={remoteStreams}
              viewerCounts={viewerCounts}
              isAdmin={isAdmin}
              onExpandStream={(s, i, sl) =>
                setLiveModalMatch({ stage: s, index: i, slots: sl })
              }
              onStopShare={(k) => {
                void stopScreenShare(k);
              }}
            />
          </div>
        </>
      )}

      <BracketModal
        modal={modal}
        authLoading={authLoading}
        authStatus={authStatus}
        onClose={() => setModal(null)}
        onPasswordLogin={handlePasswordLogin}
        onSaveTeam={(seed, name) => {
          const res = updateTeamName(data, seed, name);
          if (!res.ok) return res.error;
          void persistBracket(res.data, 'Nama tim tersimpan.');
          return null;
        }}
        onSaveSchedule={(stage, index, value) => {
          const next = updateMatchSchedule(data, stage, index, value);
          void persistBracket(next, 'Jadwal pertandingan tersimpan.');
          return null;
        }}
        onSaveFormat={(stage, index, value) => {
          const res = updateMatchFormat(data, stage, index, value);
          if (!res.ok) return res.error;
          void persistBracket(res.data, 'Format pertandingan tersimpan.');
          return null;
        }}
        onSaveScore={(stage, index, value) => {
          const res = updateMatchScore(data, stage, index, value);
          if (!res.ok) return res.error;
          void persistBracket(res.data, 'Skor pertandingan tersimpan.');
          return null;
        }}
        onSaveDiscord={(url) => {
          const res = updateDiscordUrl(data, url);
          if (!res.ok) return res.error;
          void persistBracket(
            res.data,
            res.data.discordUrl ? 'Link Discord tersimpan.' : 'Link Discord dihapus.'
          );
          return null;
        }}
        onConfirmReset={() => {
          void persistBracket(
            createInitialBracketState(),
            'Bracket berhasil direset ke pengaturan awal.'
          );
        }}
      />

      {liveModalMatch && (
        <LiveStreamModal
          open={Boolean(liveModalMatch)}
          matchStage={liveModalMatch.stage}
          matchIndex={liveModalMatch.index}
          slots={liveModalMatch.slots}
          data={data}
          streamState={
            streams[`${liveModalMatch.stage}-${liveModalMatch.index}`] || {
              matchKey: `${liveModalMatch.stage}-${liveModalMatch.index}`,
              sessionId: '',
              isLive: false,
              previewImage: '',
              qualityLabel: '1080p 60fps',
              hostUid: '',
            }
          }
          localStream={localStreams[`${liveModalMatch.stage}-${liveModalMatch.index}`] || null}
          remoteStream={remoteStreams[`${liveModalMatch.stage}-${liveModalMatch.index}`] || null}
          connStatus={
            viewerConnStatus[`${liveModalMatch.stage}-${liveModalMatch.index}`] ||
            (localStreams[`${liveModalMatch.stage}-${liveModalMatch.index}`] ? 'connected' : 'connecting')
          }
          viewerCount={viewerCounts[`${liveModalMatch.stage}-${liveModalMatch.index}`] || 0}
          isAdmin={isAdmin}
          onStartShare={startScreenShare}
          onStopShare={(k) => {
            void stopScreenShare(k);
          }}
          onClose={() => setLiveModalMatch(null)}
        />
      )}

      <div
        role="status"
        aria-live="polite"
        className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1f1b45] border border-white/20 text-sm text-[#ecebff] shadow-xl transition-all duration-200 pointer-events-none ${
          toastMsg ? 'bottom-5 opacity-100 translate-y-0' : 'bottom-0 opacity-0 translate-y-4'
        }`}
      >
        {toastMsg || ''}
      </div>
    </div>
  );
}
