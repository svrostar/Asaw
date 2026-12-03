import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, LogIn, LogOut, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { BracketLines } from './components/BracketLines';
import { BracketModal, type ActiveModal, type LoginResult } from './components/BracketModal';
import { ChampionCard } from './components/ChampionCard';
import { CosmicBackground } from './components/CosmicBackground';
import { DiscordBanner } from './components/DiscordBanner';
import { MatchCard } from './components/MatchCard';
import { OpeningScreen } from './components/OpeningScreen';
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
} from './utils/bracketRules';

const ZOOM_STORAGE_KEY = 'asaw_zoom_v3';
const ZOOM_OPTIONS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 140];

interface BracketApiPayload {
  bracket?: unknown;
  authStatus?: 'configured' | 'needs_setup';
  error?: string;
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
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isAdmin = Boolean(adminToken);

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

  // Load initial state from Express server + subscribe to live SSE updates
  useEffect(() => {
    let active = true;
    const applyPayload = (payload: BracketApiPayload) => {
      if (!active || !payload) return;
      if (payload.bracket) {
        setData(normalizeBracketData(payload.bracket));
      }
      if (payload.authStatus === 'configured' || payload.authStatus === 'needs_setup') {
        setAuthStatus(payload.authStatus);
      }
    };

    void fetch('/api/bracket')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((payload: BracketApiPayload) => applyPayload(payload))
      .catch(() => {
        if (active) showToast('Gagal memuat data terbaru dari server. Menampilkan data default.');
      });

    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/bracket/stream');
      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as BracketApiPayload;
          applyPayload(payload);
        } catch {
          // ignore malformed event payload
        }
      };
    }

    return () => {
      active = false;
      es?.close();
    };
  }, [showToast]);

  // Keep authStatus synced with server whenever the login dialog opens
  useEffect(() => {
    if (modal?.type !== 'login') return;
    let active = true;
    void fetch('/api/bracket')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: BracketApiPayload | null) => {
        if (!active || !payload) return;
        if (payload.authStatus === 'configured' || payload.authStatus === 'needs_setup') {
          setAuthStatus(payload.authStatus);
        }
      })
      .catch(() => {
        // ignore transient refresh failure; handlePasswordLogin handles 409 state sync
      });
    return () => {
      active = false;
    };
  }, [modal]);

  const persistBracket = useCallback(
    async (nextRaw: BracketData, successMessage = 'Perubahan tersimpan untuk semua pengunjung') => {
      if (!adminToken) {
        showToast('Silakan masuk sebagai admin terlebih dahulu.');
        setModal({ type: 'login' });
        return;
      }
      const cleanPayload = normalizeBracketData(nextRaw);
      const prevData = data;
      setData(cleanPayload);
      setSaving(true);
      try {
        const res = await fetch('/api/bracket', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ bracket: cleanPayload }),
        });
        const body = (await res.json().catch(() => ({}))) as BracketApiPayload;
        if (res.status === 401) {
          setData(prevData);
          setAdminToken(null);
          setModal({ type: 'login' });
          showToast('Sesi admin berakhir. Silakan masukkan password kembali.');
          return;
        }
        if (!res.ok) {
          setData(prevData);
          showToast(body.error || 'Gagal menyimpan ke server. Silakan coba lagi.');
          return;
        }
        if (body.bracket) {
          setData(normalizeBracketData(body.bracket));
        }
        showToast(successMessage);
      } catch {
        setData(prevData);
        showToast('Koneksi server bermasalah. Perubahan belum tersimpan.');
      } finally {
        setSaving(false);
      }
    },
    [adminToken, data, showToast]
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
    const availH = Math.max(240, window.innerHeight - top - 56);
    const availW = Math.max(280, sc.clientWidth - 20);
    const computed = Math.floor(
      Math.max(20, Math.min(140, (availW / w) * 100, (availH / h) * 100))
    );
    return computed;
  }, []);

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
        const availH = Math.max(0, window.innerHeight - top - 60);
        br.style.minHeight = `${availH / (nextZoom / 100)}px`;
      }

      try {
        if (shouldFit) localStorage.removeItem(ZOOM_STORAGE_KEY);
        else localStorage.setItem(ZOOM_STORAGE_KEY, String(nextZoom));
      } catch {
        // ignore storage failure
      }
    },
    [applyFitZoom, showOpening]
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

  const handlePasswordLogin = async (rawPassword: string): Promise<LoginResult> => {
    const endpoint = authStatus === 'needs_setup' ? '/api/admin/setup' : '/api/admin/login';
    setAuthLoading(true);
    try {
      let res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: rawPassword }),
      });
      let body = (await res.json().catch(() => ({}))) as {
        token?: string;
        authStatus?: 'configured' | 'needs_setup';
        error?: string;
      };

      // If client thought setup was needed but another session/secret already configured it, retry login once
      if (endpoint === '/api/admin/setup' && res.status === 409) {
        setAuthStatus('configured');
        res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: rawPassword }),
        });
        body = (await res.json().catch(() => ({}))) as {
          token?: string;
          authStatus?: 'configured' | 'needs_setup';
          error?: string;
        };
      }

      if (body.authStatus === 'configured' || body.authStatus === 'needs_setup') {
        setAuthStatus(body.authStatus);
      }
      if (!res.ok || !body.token) {
        return {
          status: 'error',
          message: body.error || 'Gagal masuk. Periksa password Anda.',
        };
      }
      setAdminToken(body.token);
      setAuthStatus('configured');
      setShowOpening(false);
      showToast('Mode Admin Aktif');
      return { status: 'success' };
    } catch {
      return {
        status: 'error',
        message: 'Tidak dapat terhubung ke server. Coba lagi.',
      };
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setAdminToken(null);
    setModal(null);
    showToast('Keluar dari Mode Admin');
  };

  const completedMatches = countCompletedMatches(data);
  const progressPct = (completedMatches / TOTAL_TOURNAMENT_MATCHES) * 100;

  return (
    <div className="min-h-screen relative text-[#ecebff]">
      <CosmicBackground championSeed={data.champion} />

      {showOpening ? (
        <OpeningScreen
          data={data}
          isAdmin={isAdmin}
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
                      onClick={handleLogout}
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
                  <BracketLines bracketRef={bracketRef} data={data} zoom={zoom} />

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
                          {STAGE_PAIRINGS[stage.key].map((pair, idx) => (
                            <MatchCard
                              key={`${stage.key}-${idx}`}
                              data={data}
                              stage={stage.key}
                              index={idx}
                              slots={pair}
                              isAdmin={isAdmin}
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
                          ))}
                        </div>

                        {llMatchProps && (
                          <MatchCard
                            data={data}
                            stage="ll"
                            index={llMatchProps.index}
                            slots={llMatchProps.slots}
                            isAdmin={isAdmin}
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
          void persistBracket(createInitialBracketState(), 'Bracket berhasil direset ke pengaturan awal.');
        }}
      />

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
