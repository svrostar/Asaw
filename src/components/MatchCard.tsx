import { type CSSProperties } from 'react';
import {
  Calendar,
  ChevronRight,
  Clock,
  Maximize2,
  MonitorOff,
  MonitorUp,
  Pencil,
  Radio,
  Target,
  Trophy,
} from 'lucide-react';
import {
  formatScheduleLabel,
  getFeedSeed,
  getMatchTitle,
  getMatchWinner,
  getPlaceholderLabel,
  getTeamBySeed,
  type BracketData,
  type ScheduleStageKey,
} from '../utils/bracketRules';
import type { MatchStreamState } from '../utils/streamSignaling';

interface MatchCardProps {
  data: BracketData;
  stage: ScheduleStageKey;
  index: number;
  slots: number[];
  isAdmin: boolean;
  customStyle?: CSSProperties;
  streamState?: MatchStreamState;
  localStream?: MediaStream | null;
  viewerCount?: number;
  onOpenStream: (stage: ScheduleStageKey, index: number, slots: number[]) => void;
  onStopShare: (matchKey: string) => void;
  onPickWinner: (stage: ScheduleStageKey, index: number, seed: number) => void;
  onEditTeam: (seed: number) => void;
  onEditFormat: (stage: ScheduleStageKey, index: number) => void;
  onEditScore: (stage: ScheduleStageKey, index: number) => void;
  onEditSchedule: (stage: ScheduleStageKey, index: number, title: string) => void;
}

export function MatchCard({
  data,
  stage,
  index,
  slots,
  isAdmin,
  customStyle,
  streamState,
  localStream,
  viewerCount = 0,
  onOpenStream,
  onStopShare,
  onPickWinner,
  onEditTeam,
  onEditFormat,
  onEditScore,
  onEditSchedule,
}: MatchCardProps) {
  const title = getMatchTitle(stage, index);
  const scheduleRaw = (data.schedules[stage]?.[index] || '').trim();
  const scheduleLabel = formatScheduleLabel(scheduleRaw);
  const hasFullDate = /(\d{1,2}) (\w{3}) (\d{4}) · (\d{2}:\d{2})/.test(scheduleRaw);
  const key = `${stage}-${index}`;
  const fmt = data.fmts[key] || 'BO1';
  const scoreVal = data.scores[key] || '';
  const scoreLabel = scoreVal ? `Skor ${scoreVal.replace('-', ' - ')}` : 'Skor belum diisi';
  const winnerSeed = getMatchWinner(data, stage, index);

  const isLive = Boolean(streamState?.isLive || localStream);
  const qualityLabel = streamState?.qualityLabel || '1080p 60fps';

  return (
    <div
      className={`match-card s-${stage}`}
      id={`c-${stage}-${index}`}
      style={customStyle}
    >
      {(stage === 'r6' || stage === 'final') && <i className="card-inner" aria-hidden="true" />}

      {/* Format Badge / Button + Compact Red LIVE Badge (only when live) */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-1">
        {isAdmin ? (
          <button
            type="button"
            onClick={() => onEditFormat(stage, index)}
            aria-label={`Ubah format ${title}`}
            className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border border-[var(--c)] bg-white/5 hover:bg-white/15 text-[#ecebff] cursor-pointer font-tabular whitespace-nowrap shrink-0"
          >
            <span>{fmt}</span>
            <Pencil className="w-2.5 h-2.5 opacity-80" aria-hidden="true" />
          </button>
        ) : (
          <span className="inline-flex items-center text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border border-[var(--c)] bg-white/5 text-[#ecebff] font-tabular whitespace-nowrap shrink-0">
            {fmt}
          </span>
        )}

        {isLive && (
          <button
            type="button"
            onClick={() => onOpenStream(stage, index, slots)}
            aria-label={`Tonton live ${title}`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-500 border border-red-400/80 text-white text-[10px] font-extrabold tracking-wider cursor-pointer shadow-[0_0_12px_rgba(220,38,38,0.8)] shrink-0"
          >
            <Radio className="w-2.5 h-2.5 animate-pulse" aria-hidden="true" />
            <span>LIVE</span>
          </button>
        )}
      </div>

      {/* Match Header + Schedule */}
      <div className="relative z-10 flex justify-between items-center gap-2 px-1">
        <b className="text-[11px] text-[#9591bd] font-tabular tracking-wide">{title}</b>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => onEditSchedule(stage, index, title)}
            aria-label={`Atur jadwal ${title}`}
            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer font-tabular ${
              scheduleRaw
                ? 'border-amber-400/35 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20'
                : 'border-white/15 bg-white/5 text-[#9591bd] italic hover:bg-white/10'
            }`}
          >
            {hasFullDate ? (
              <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{scheduleLabel}</span>
            <Pencil className="w-2.5 h-2.5 opacity-80 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <span
            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border font-tabular ${
              scheduleRaw
                ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                : 'border-white/15 bg-white/5 text-[#9591bd] italic'
            }`}
          >
            {hasFullDate ? (
              <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{scheduleLabel}</span>
          </span>
        )}
      </div>

      {/* Team Rows */}
      {slots.map((slotRef) => {
        const seed = getFeedSeed(data, stage, slotRef);
        const team = getTeamBySeed(data, seed);
        const isWin = Boolean(seed && winnerSeed === seed);
        const isLose = Boolean(seed && winnerSeed && winnerSeed !== seed);
        const placeholder = getPlaceholderLabel(stage, slotRef);
        const canEdit = isAdmin && team !== null && seed !== null;

        return (
          <div
            key={`${key}-slot-${slotRef}`}
            className={`team-row ${isWin ? 'win' : isLose ? 'lose' : team ? '' : 'empty'}`}
          >
            {seed !== null && (
              <span
                className={`min-w-6 h-6 inline-flex items-center justify-center rounded-[7px] text-[11px] font-bold font-tabular shrink-0 ${
                  isWin ? 'bg-amber-400 text-[#3b2a00]' : 'bg-white/12 text-[#c9c6ee]'
                }`}
              >
                {seed}
              </span>
            )}

            <span className="team-name flex-1 min-w-0 break-words">
              {team ? team.name : placeholder}
            </span>

            <span className="flex items-center gap-1.5 shrink-0">
              {team && isWin && (
                <em className="not-italic text-[10px] font-bold px-1.5 py-0.5 rounded-[7px] bg-amber-400 text-[#3b2a00]">
                  WIN
                </em>
              )}
              {team && isLose && (
                <em className="not-italic text-[10px] font-bold px-1.5 py-0.5 rounded-[7px] bg-red-500/20 text-red-200 border border-red-500/60">
                  LOSE
                </em>
              )}

              {canEdit && stage === 'r12' && (
                <button
                  type="button"
                  onClick={() => onEditTeam(seed)}
                  aria-label={`Edit nama tim ${team.name}`}
                  className="text-[11px] font-bold px-2 py-0.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer whitespace-nowrap"
                >
                  Edit
                </button>
              )}

              {canEdit && (
                <button
                  type="button"
                  onClick={() => onPickWinner(stage, index, seed)}
                  aria-label={`${isWin ? 'Batalkan' : 'Pilih'} pemenang ${team.name} di ${title}`}
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border cursor-pointer whitespace-nowrap ${
                    isWin
                      ? 'bg-black/60 border-white/20 text-[#ecebff] hover:bg-black/80'
                      : 'bg-sky-400/15 border-sky-400/45 text-sky-200 hover:bg-sky-400/25'
                  }`}
                >
                  {isWin ? 'Batal' : 'Pilih'}
                </button>
              )}

              {!team && (
                <span className="text-white/25" aria-hidden="true">
                  {stage === 'final' ? (
                    <Trophy className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </span>
              )}
            </span>
          </div>
        );
      })}

      {/* Score Row */}
      <div className="relative z-10 flex items-center gap-2 px-1">
        {isAdmin ? (
          <button
            type="button"
            onClick={() => onEditScore(stage, index)}
            aria-label={`Atur skor ${title}`}
            className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border border-[var(--c)] bg-white/5 hover:bg-white/15 cursor-pointer font-tabular whitespace-nowrap ${
              scoreVal ? 'text-[#ecebff]' : 'text-[#9591bd] italic border-dashed'
            }`}
          >
            <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{scoreLabel}</span>
            <Pencil className="w-2.5 h-2.5 opacity-80 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <span
            className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border border-[var(--c)] bg-white/5 font-tabular whitespace-nowrap ${
              scoreVal ? 'text-[#ecebff]' : 'text-[#9591bd] italic border-dashed'
            }`}
          >
            <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{scoreLabel}</span>
          </span>
        )}
      </div>

      {/* Admin-only per-match share controls (live video preview lives in LivePreviewDock below the bracket) */}
      {isAdmin && (
        <div className="relative z-10 pt-1">
          {localStream ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/10">
              <button
                type="button"
                onClick={() => onOpenStream(stage, index, slots)}
                className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer truncate"
              >
                <Maximize2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Live {qualityLabel} · {viewerCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onStopShare(key)}
                aria-label={`Hentikan bagikan layar ${title}`}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border border-red-400/50 bg-red-600/25 hover:bg-red-600/40 text-red-200 cursor-pointer shrink-0"
              >
                <MonitorOff className="w-3 h-3" aria-hidden="true" />
                <span>Stop</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenStream(stage, index, slots)}
              aria-label={`Bagikan layar untuk ${title}`}
              className="w-full inline-flex items-center justify-between gap-2 text-[11px] font-bold px-3 py-1.5 rounded-xl border border-[#5865f2]/60 bg-[#5865f2]/15 hover:bg-[#5865f2]/30 text-[#e0e4ff] cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <MonitorUp className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                <span>Bagikan Layar</span>
              </span>
              <span className="text-[9.5px] font-tabular px-1.5 py-0.5 rounded-md bg-black/35 border border-white/15 text-sky-200 shrink-0">
                1080p 60fps
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
