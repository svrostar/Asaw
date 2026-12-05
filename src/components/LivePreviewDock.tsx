import { useEffect, useRef, useState } from 'react';
import { Maximize2, MonitorOff, Radio } from 'lucide-react';
import {
  getFeedSeed,
  getMatchTitle,
  getTeamBySeed,
  type BracketData,
  type ScheduleStageKey,
} from '../utils/bracketRules';
import {
  getActiveLiveMatchKeys,
  type MatchDescriptor,
  type MatchStreamState,
} from '../utils/streamSignaling';

interface LivePreviewTileProps {
  desc: MatchDescriptor;
  data: BracketData;
  streamState?: MatchStreamState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  viewerCount: number;
  isAdmin: boolean;
  onExpand: (stage: ScheduleStageKey, index: number, slots: number[]) => void;
  onStopShare: (matchKey: string) => void;
}

function LivePreviewTile({
  desc,
  data,
  streamState,
  localStream,
  remoteStream,
  viewerCount,
  isAdmin,
  onExpand,
  onStopShare,
}: LivePreviewTileProps) {
  const title = getMatchTitle(desc.stage, desc.index);
  const t1 = getTeamBySeed(data, getFeedSeed(data, desc.stage, desc.slots[0]))?.name || 'TBA';
  const t2 = getTeamBySeed(data, getFeedSeed(data, desc.stage, desc.slots[1]))?.name || 'TBA';
  const qualityLabel = streamState?.qualityLabel || '1080p 60fps';
  const activeStream = localStream || remoteStream || null;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    setVideoReady(false);
    const el = videoRef.current;
    if (!el) return;
    if (activeStream) {
      el.srcObject = activeStream;
      if (el.readyState >= 2 && el.videoWidth > 0) {
        setVideoReady(true);
      }
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [activeStream]);

  return (
    <div className="w-[260px] sm:w-[285px] shrink-0 rounded-2xl border border-red-500/65 bg-[#120e28] overflow-hidden shadow-[0_8px_28px_-8px_rgba(220,38,38,0.6)]">
      <button
        type="button"
        onClick={() => onExpand(desc.stage, desc.index, desc.slots)}
        aria-label={`Perbesar live ${title} ${t1} vs ${t2}`}
        className="group relative block w-full h-[146px] bg-black overflow-hidden cursor-pointer text-left"
      >
        {streamState?.previewImage && !videoReady && (
          <img
            src={streamState.previewImage}
            alt={`Cuplikan live ${title}`}
            className="absolute inset-0 w-full h-full object-cover opacity-95 group-hover:scale-[1.02] transition-transform duration-200"
          />
        )}

        {activeStream ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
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
            className={`w-full h-full object-cover transition-opacity duration-200 group-hover:scale-[1.02] ${
              videoReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />
        ) : (
          !streamState?.previewImage && (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#231029] to-[#0a0818]">
              <span className="text-xs font-semibold text-red-200/90">
                Menghubungkan siaran live…
              </span>
            </div>
          )
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35" />

        <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 border border-red-400/85 text-white text-[10.5px] font-extrabold tracking-wider shadow-[0_0_12px_rgba(220,38,38,0.9)]">
          <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
          <span>LIVE</span>
        </span>

        <span className="absolute top-2 right-2 inline-flex items-center px-1.5 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-bold font-tabular text-sky-200">
          {qualityLabel}
        </span>

        <span className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-bold text-white">
          <span className="truncate">Klik untuk perbesar live</span>
          <Maximize2 className="w-3.5 h-3.5 text-red-200 shrink-0" aria-hidden="true" />
        </span>
      </button>

      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#171234] border-t border-white/10">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#ecebff] truncate">
            {title} · {t1} vs {t2}
          </div>
          {isAdmin && localStream && (
            <div className="text-[10px] text-emerald-300 font-semibold">
              {viewerCount} penonton aktif
            </div>
          )}
        </div>

        {isAdmin && localStream && (
          <button
            type="button"
            onClick={() => onStopShare(desc.matchKey)}
            aria-label={`Hentikan live ${title}`}
            className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-1 rounded-lg border border-red-400/50 bg-red-600/25 hover:bg-red-600/45 text-red-200 cursor-pointer shrink-0"
          >
            <MonitorOff className="w-3 h-3" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}
      </div>
    </div>
  );
}

interface LivePreviewDockProps {
  data: BracketData;
  streams: Record<string, MatchStreamState>;
  localStreams: Record<string, MediaStream>;
  remoteStreams: Record<string, MediaStream>;
  viewerCounts: Record<string, number>;
  isAdmin: boolean;
  onExpandStream: (stage: ScheduleStageKey, index: number, slots: number[]) => void;
  onStopShare: (matchKey: string) => void;
}

export function LivePreviewDock({
  data,
  streams,
  localStreams,
  remoteStreams,
  viewerCounts,
  isAdmin,
  onExpandStream,
  onStopShare,
}: LivePreviewDockProps) {
  const activeMatches = getActiveLiveMatchKeys(streams, localStreams);
  if (activeMatches.length === 0) return null;

  return (
    <section
      aria-label="Cuplikan Live Pertandingan"
      className="mt-3 rounded-2xl border border-red-500/35 bg-[#100d24]/90 p-3.5 shadow-[0_12px_36px_-12px_rgba(220,38,38,0.45)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[10.5px] font-extrabold tracking-wider">
            <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
            <span>LIVE</span>
          </span>
          <h2 className="text-xs sm:text-sm font-bold text-[#ecebff] m-0">
            Cuplikan Live Pertandingan ({activeMatches.length})
          </h2>
        </div>
        <span className="text-[11px] text-[#a7a3cf]">
          Klik cuplikan di bawah untuk memperbesar layar live
        </span>
      </div>

      <div className="flex flex-wrap gap-3.5">
        {activeMatches.map((desc) => (
          <LivePreviewTile
            key={desc.matchKey}
            desc={desc}
            data={data}
            streamState={streams[desc.matchKey]}
            localStream={localStreams[desc.matchKey] || null}
            remoteStream={remoteStreams[desc.matchKey] || null}
            viewerCount={viewerCounts[desc.matchKey] || 0}
            isAdmin={isAdmin}
            onExpand={onExpandStream}
            onStopShare={onStopShare}
          />
        ))}
      </div>
    </section>
  );
}
