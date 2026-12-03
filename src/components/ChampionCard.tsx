import { Crown } from 'lucide-react';
import { CHAMPION_AURA, getTeamBySeed, type BracketData } from '../utils/bracketRules';

export function ChampionCard({ data }: { data: BracketData }) {
  const champTeam = getTeamBySeed(data, data.champion);

  return (
    <section
      className="stage-col flex flex-col min-w-0 snap-start"
      style={{ '--c': CHAMPION_AURA.color, '--d': '1.8s' } as React.CSSProperties}
    >
      <div className="flex justify-between items-end mb-3 px-1 gap-2">
        <div>
          <h2 className="stage-pill">{CHAMPION_AURA.title}</h2>
          <small className="text-[#9591bd] text-[11px] block mt-1">{CHAMPION_AURA.subtitle}</small>
        </div>
        <div className="aura-power">
          <span className="whitespace-nowrap">{CHAMPION_AURA.auraName}</span>
          <span className="aura-dots" aria-hidden="true">
            {Array.from({ length: 5 }, (_, idx) => (
              <i key={idx} className={idx < CHAMPION_AURA.auraLevel ? 'on' : ''} />
            ))}
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center py-8">
        <div
          className={`champ-card${champTeam ? ' on' : ''}`}
          data-testid="champion-card"
        >
          {champTeam && <i className="card-inner" aria-hidden="true" />}
          <i className="champ-sparkle" style={{ top: 12, left: 16 }} aria-hidden="true">
            ✦
          </i>
          <i
            className="champ-sparkle"
            style={{ top: 16, right: 20, animationDelay: '0.8s' }}
            aria-hidden="true"
          >
            ✦
          </i>
          <i
            className="champ-sparkle"
            style={{ bottom: 12, left: 24, animationDelay: '1.4s' }}
            aria-hidden="true"
          >
            ✦
          </i>

          <div className="champ-crown" aria-hidden="true">
            <Crown className="w-6 h-6" />
          </div>
          <div className="relative z-1 text-xs font-bold text-amber-300 tracking-wider">JUARA 1</div>
          <div
            className={`relative z-1 mt-1.5 break-words ${
              champTeam
                ? 'text-[17px] font-bold text-[#ecebff]'
                : 'text-sm italic font-medium text-[#9591bd]'
            }`}
          >
            {champTeam ? champTeam.name : 'Menunggu Final…'}
          </div>
        </div>
      </div>

      {/* Matches the bottom L vs L row height so JUARA 1 aligns horizontally with FINAL */}
      <div
        aria-hidden="true"
        className="invisible pointer-events-none select-none"
        style={{ height: 214, marginTop: 28 }}
      />
    </section>
  );
}
