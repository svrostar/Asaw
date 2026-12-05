import { ArrowRight, Crown, LogIn, MessageSquare, ShieldCheck, Sparkles } from 'lucide-react';
import {
  countCompletedMatches,
  getTeamBySeed,
  TOTAL_TOURNAMENT_MATCHES,
  type BracketData,
} from '../utils/bracketRules';

interface OpeningScreenProps {
  data: BracketData;
  isAdmin: boolean;
  liveCount?: number;
  onEnterBracket: () => void;
  onOpenAdminLogin: () => void;
}

export function OpeningScreen({
  data,
  isAdmin,
  liveCount = 0,
  onEnterBracket,
  onOpenAdminLogin,
}: OpeningScreenProps) {
  const completed = countCompletedMatches(data);
  const championTeam = getTeamBySeed(data, data.champion);
  const hasDiscord = /^https?:\/\/.+$/i.test(data.discordUrl);

  return (
    <div
      className="relative min-h-screen flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8"
      data-testid="opening-screen"
    >
      {/* Top minimal bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <span className="text-sm font-bold tracking-wider text-[#ecebff]/90 whitespace-nowrap">
          12 BESAR ARENA
        </span>
        <div className="flex items-center gap-2.5">
          {hasDiscord && (
            <a
              href={data.discordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-indigo-400/35 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-100 whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Join Discord</span>
            </a>
          )}
          {!isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-[#ecebff] cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Login Admin</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 text-emerald-300 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mode Admin Aktif</span>
            </span>
          )}
        </div>
      </div>

      {/* Center Hero Crest & Roster */}
      <main className="max-w-4xl w-full mx-auto my-auto py-8 flex flex-col items-center text-center">
        {/* Aura Emblem */}
        <div className="opening-emblem mb-6" aria-hidden="true">
          <span className="opening-ring opening-ring-outer" />
          <span className="opening-ring opening-ring-inner" />
          <div className="opening-crest">
            <Crown className="w-9 h-9 text-amber-300" />
          </div>
        </div>

        <h1 className="opening-title text-balance">
          {data.tournamentTitle === 'Bracket'
            ? 'Bracket Turnamen 12 Besar'
            : data.tournamentTitle}
        </h1>

        <p className="mt-3 max-w-xl text-sm sm:text-base text-[#b8b4dc] leading-relaxed">
          Pertarungan 12 klub terbaik menuju tahta Juara 1 melalui babak 12 Besar, 6 Besar,
          kesempatan kedua L vs L, Semifinal, hingga Grand Final.
        </p>

        {/* Clean Unboxed Live Summary Metadata */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#9591bd] font-tabular">
          <span className="text-[#ecebff] font-semibold">12 Klub Terdaftar</span>
          <span aria-hidden="true">·</span>
          <span>{completed}/{TOTAL_TOURNAMENT_MATCHES} Match Selesai</span>
          <span aria-hidden="true">·</span>
          <span className={championTeam ? 'text-amber-300 font-bold' : ''}>
            {championTeam ? `Juara 1: ${championTeam.name}` : 'Juara: Menunggu Final'}
          </span>
          {liveCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-rose-300 font-bold">{liveCount} Match Sedang Live</span>
            </>
          )}
        </div>

        {/* Primary CTA */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onEnterBracket}
            className="opening-cta inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl font-bold text-base text-white cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Masuk ke Bracket</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 12 Participating Clubs Grid */}
        <section
          aria-label="Daftar Klub Peserta"
          className="mt-9 w-full rounded-2xl border border-white/12 bg-[#110e27]/80 p-4 sm:p-5 text-left shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold tracking-wider uppercase text-[#a7a3cf] m-0">
              Daftar Peserta Turnamen
            </h2>
            <span className="text-xs text-[#9591bd] font-tabular">12 Tim</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {data.teams.map((team) => {
              const isChamp = data.champion === team.seed;
              return (
                <div
                  key={team.seed}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-sm transition-colors ${
                    isChamp
                      ? 'border-amber-400/70 bg-amber-400/15 text-amber-100 font-bold'
                      : 'border-white/10 bg-white/[0.04] text-[#ecebff]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 inline-flex items-center justify-center rounded-lg text-[11px] font-bold font-tabular shrink-0 ${
                      isChamp
                        ? 'bg-amber-400 text-[#3b2a00]'
                        : 'bg-white/12 text-[#c9c6ee]'
                    }`}
                  >
                    {team.seed}
                  </span>
                  <span className="truncate">{team.name}</span>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-[#7c78a6]">
        Perubahan jadwal, skor, dan pemenang oleh admin tersimpan otomatis untuk semua pengunjung.
      </footer>
    </div>
  );
}
