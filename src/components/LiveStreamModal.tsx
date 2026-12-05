import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Headphones,
  Maximize2,
  MonitorOff,
  MonitorUp,
  Radio,
  RefreshCw,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { StartShareOptions, StartShareResult } from '../hooks/useMatchScreenShare';
import {
  getFeedSeed,
  getMatchTitle,
  getTeamBySeed,
  type BracketData,
  type ScheduleStageKey,
} from '../utils/bracketRules';
import {
  STREAM_QUALITY_PRESETS,
  type MatchStreamState,
  type StreamQualityKey,
  type ViewerConnStatus,
} from '../utils/streamSignaling';

interface LiveStreamModalProps {
  open: boolean;
  matchStage: ScheduleStageKey;
  matchIndex: number;
  slots: number[];
  data: BracketData;
  streamState: MatchStreamState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connStatus: ViewerConnStatus;
  viewerCount: number;
  isAdmin: boolean;
  onStartShare: (matchKey: string, options: StartShareOptions) => Promise<StartShareResult>;
  onStopShare: (matchKey: string) => void;
  onClose: () => void;
}

const QUALITY_ORDER: StreamQualityKey[] = ['1080p60', '720p60', '720p30'];

export function LiveStreamModal({
  open,
  matchStage,
  matchIndex,
  slots,
  data,
  streamState,
  localStream,
  remoteStream,
  connStatus,
  viewerCount,
  isAdmin,
  onStartShare,
  onStopShare,
  onClose,
}: LiveStreamModalProps) {
  const matchKey = `${matchStage}-${matchIndex}`;
  const title = getMatchTitle(matchStage, matchIndex);
  const fmt = data.fmts[matchKey] || 'BO1';
  const score = data.scores[matchKey] || '';

  const t1 = getTeamBySeed(data, getFeedSeed(data, matchStage, slots[0]))?.name || 'TBA';
  const t2 = getTeamBySeed(data, getFeedSeed(data, matchStage, slots[1]))?.name || 'TBA';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [muted, setMuted] = useState(true);
  const [selectedQuality, setSelectedQuality] = useState<StreamQualityKey>('1080p60');
  const [shareAudio, setShareAudio] = useState(true);
  const [starting, setStarting] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [videoReady, setVideoReady] = useState(false);

  const isLocalHost = Boolean(localStream);
  const activeVideoStream = localStream || remoteStream;
  const activeQualityLabel =
    isLocalHost
      ? STREAM_QUALITY_PRESETS[selectedQuality].label
      : streamState.qualityLabel || STREAM_QUALITY_PRESETS['1080p60'].label;

  useEffect(() => {
    setShareError(null);
    setStarting(false);
  }, [matchKey, open]);

  // Bind active MediaStream to <video> and detect real decoded frames
  useEffect(() => {
    setVideoReady(false);
    const el = videoRef.current;
    if (!el) return;
    if (activeVideoStream) {
      el.srcObject = activeVideoStream;
      if (el.readyState >= 2 && el.videoWidth > 0) {
        setVideoReady(true);
      }
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [activeVideoStream, open]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleGoLive = async () => {
    setShareError(null);
    setStarting(true);
    try {
      const res = await onStartShare(matchKey, {
        quality: selectedQuality,
        shareAudio,
      });
      if (!res.ok) {
        setShareError(res.error);
      }
    } catch {
      setShareError('Gagal memulai siaran layar. Coba buka di browser Chrome/Edge PC.');
    } finally {
      setStarting(false);
    }
  };

  const showLiveStage = Boolean(activeVideoStream || streamState.isLive);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04030a]/90 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-stream-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        className="w-full max-w-4xl rounded-[20px] border border-white/15 bg-[#120f28] text-[#ecebff] shadow-2xl overflow-hidden flex flex-col fullscreen:max-w-none fullscreen:w-screen fullscreen:h-screen fullscreen:rounded-none fullscreen:border-0"
      >
        {/* Discord-Style Top Header Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#191538]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full ${
                streamState.isLive || isLocalHost
                  ? 'bg-red-600 text-white border border-red-400/80 shadow-[0_0_12px_rgba(220,38,38,0.8)]'
                  : 'bg-[#5865f2]/20 text-indigo-200 border border-[#5865f2]/50'
              }`}
            >
              <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
              <span>{streamState.isLive || isLocalHost ? 'LIVE' : 'RUANG STREAM'}</span>
            </span>

            <h3 id="live-stream-modal-title" className="text-sm sm:text-base font-bold m-0 truncate">
              {title} · {t1} vs {t2}
            </h3>

            <span className="text-xs font-tabular px-2 py-0.5 rounded-md bg-white/10 text-[#c9c6ee]">
              {fmt}
              {score ? ` · Skor ${score}` : ''}
            </span>

            {(streamState.isLive || isLocalHost) && (
              <span className="text-[11px] font-tabular font-bold px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-200">
                {activeQualityLabel}
              </span>
            )}

            {isLocalHost && (
              <span className="inline-flex items-center gap-1 text-[11px] font-tabular px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                <Users className="w-3 h-3" aria-hidden="true" />
                <span>{viewerCount} penonton</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLocalHost && activeVideoStream && (
              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                {muted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    <span>Aktifkan Suara</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Suara Aktif</span>
                  </>
                )}
              </button>
            )}

            {isAdmin && isLocalHost && (
              <>
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleGoLive()}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border border-indigo-400/45 bg-[#5865f2]/25 hover:bg-[#5865f2]/45 text-indigo-100 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${starting ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Ganti Layar</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStopShare(matchKey)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border border-rose-400/45 bg-rose-600/25 hover:bg-rose-600/40 text-rose-200 cursor-pointer"
                >
                  <MonitorOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hentikan Share</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Layar penuh"
              className="p-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup live stream"
              className="p-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main Viewport / Discord Go Live Studio */}
        <div
          className={`relative flex-1 min-h-[320px] sm:aspect-video fullscreen:aspect-auto w-full bg-[#07060f] flex items-center justify-center overflow-hidden ${
            showLiveStage ? 'p-0' : 'overflow-y-auto p-4 sm:p-0'
          }`}
        >
          {showLiveStage ? (
            <>
              {!videoReady && streamState.previewImage && (
                <img
                  src={streamState.previewImage}
                  alt={`Preview live ${title}`}
                  className="w-full h-full object-contain bg-black"
                />
              )}

              {!videoReady && !streamState.previewImage && (
                <div className="flex flex-col items-center gap-2 text-center px-6">
                  <Wifi className="w-8 h-8 text-indigo-300 animate-pulse" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#ecebff] m-0">
                    Menghubungkan siaran layar {activeQualityLabel} dari admin…
                  </p>
                  <p className="text-xs text-[#9591bd] m-0">
                    Tunggu beberapa detik hingga tampilan game atau preview muncul.
                  </p>
                </div>
              )}

              {activeVideoStream && (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted={isLocalHost || muted}
                  onLoadedMetadata={(e) => {
                    if (e.currentTarget.videoWidth > 0) setVideoReady(true);
                  }}
                  onLoadedData={(e) => {
                    if (e.currentTarget.videoWidth > 0) setVideoReady(true);
                  }}
                  onCanPlay={(e) => {
                    if (e.currentTarget.videoWidth > 0) setVideoReady(true);
                  }}
                  onPlaying={(e) => {
                    if (e.currentTarget.videoWidth > 0) setVideoReady(true);
                  }}
                  onResize={(e) => {
                    if (e.currentTarget.videoWidth > 0) setVideoReady(true);
                  }}
                  className={`w-full h-full object-contain bg-black transition-opacity duration-150 ${
                    videoReady
                      ? 'relative opacity-100'
                      : 'absolute inset-0 opacity-0 pointer-events-none'
                  }`}
                />
              )}

              {/* Subtle status footer inside live theater */}
              <div className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] text-[#ecebff]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    videoReady && connStatus === 'connected'
                      ? 'bg-emerald-400'
                      : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span>
                  {isLocalHost
                    ? `Siaran Aktif (${activeQualityLabel}) · ${viewerCount} penonton`
                    : videoReady && connStatus === 'connected'
                    ? `Siaran Langsung Tersambung (${activeQualityLabel})`
                    : streamState.previewImage
                    ? `Menampilkan preview langsung (${activeQualityLabel})…`
                    : `Menghubungkan siaran ${activeQualityLabel}…`}
                </span>
              </div>
            </>
          ) : isAdmin ? (
            /* Discord-Style Go Live Configuration Studio */
            <div className="w-full max-w-lg mx-auto rounded-2xl border border-[#5865f2]/40 bg-[#171333] p-5 shadow-xl flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold m-0 text-white">
                    Bagikan Layar — {title}
                  </h4>
                  <p className="text-xs text-[#9591bd] mt-1 mb-0">
                    Pilih kualitas siaran bergaya Discord. Pengunjung web akan langsung melihat preview di kartu bracket dan menonton live.
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#5865f2]/20 border border-[#5865f2]/50 text-[11px] font-bold font-tabular text-indigo-200 shrink-0">
                  WebRTC HD
                </span>
              </div>

              {/* Quality Presets */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#c9c6ee]">Resolusi &amp; Frame Rate</span>
                <div className="grid grid-cols-3 gap-2">
                  {QUALITY_ORDER.map((qKey) => {
                    const preset = STREAM_QUALITY_PRESETS[qKey];
                    const active = selectedQuality === qKey;
                    return (
                      <button
                        key={qKey}
                        type="button"
                        onClick={() => setSelectedQuality(qKey)}
                        className={`px-3 py-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-[#5865f2] bg-[#5865f2]/25 text-white shadow-[0_0_16px_-6px_#5865f2]'
                            : 'border-white/15 bg-white/5 hover:bg-white/10 text-[#b5b1db]'
                        }`}
                      >
                        <div className="text-xs font-bold font-tabular">{preset.label}</div>
                        <div className="text-[10px] opacity-80 mt-0.5">
                          {qKey === '1080p60'
                            ? 'Full HD · 8 Mbps'
                            : qKey === '720p60'
                            ? 'Lancar · 4.5 Mbps'
                            : 'Hemat Data · 2.5 Mbps'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* System/Tab Audio Toggle */}
              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#ecebff]">
                  <Headphones className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>Bagikan Audio Game / Tab (jika didukung browser)</span>
                </span>
                <input
                  type="checkbox"
                  checked={shareAudio}
                  onChange={(e) => setShareAudio(e.target.checked)}
                  className="w-4 h-4 accent-[#5865f2] cursor-pointer"
                />
              </label>

              {shareError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-100 text-xs"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{shareError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 text-xs font-bold text-[#ecebff] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleGoLive()}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#5865f2] hover:bg-[#4752c4] text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  <MonitorUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {starting
                      ? 'Membuka pilihan layar…'
                      : `Mulai Siaran (${STREAM_QUALITY_PRESETS[selectedQuality].label})`}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            /* Visitor Offline Room State */
            <div className="flex flex-col items-center gap-2.5 text-center px-6 max-w-md">
              <div className="w-12 h-12 rounded-2xl border border-white/15 bg-white/5 flex items-center justify-center">
                <Wifi className="w-6 h-6 text-[#9591bd]" aria-hidden="true" />
              </div>
              <p className="text-sm font-bold text-[#ecebff] m-0">
                Admin belum memulai siaran layar pada pertandingan {title}.
              </p>
              <p className="text-xs text-[#9591bd] m-0 leading-relaxed">
                Saat admin menekan Bagikan Layar (kualitas hingga 1080p 60fps), preview dan siaran langsung akan otomatis tampil di sini.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
