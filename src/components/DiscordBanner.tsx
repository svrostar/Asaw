import { MessageSquare, Pencil } from 'lucide-react';

interface DiscordBannerProps {
  discordUrl: string;
  isAdmin: boolean;
  onEditDiscord: () => void;
  onMissingDiscord: () => void;
}

export function DiscordBanner({
  discordUrl,
  isAdmin,
  onEditDiscord,
  onMissingDiscord,
}: DiscordBannerProps) {
  const hasUrl = /^https?:\/\/.+$/i.test(discordUrl);

  return (
    <div className="discord-banner">
      {hasUrl ? (
        <a
          href={discordUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="discord-cta whitespace-nowrap shrink-0"
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Join Discord</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={isAdmin ? onEditDiscord : onMissingDiscord}
          className="discord-cta whitespace-nowrap shrink-0"
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Join Discord</span>
        </button>
      )}
      <span className="text-[13px] text-[#e8e9ff] text-center">
        Gabung server untuk info jadwal dan hasil pertandingan
      </span>
      {isAdmin && (
        <button
          type="button"
          onClick={onEditDiscord}
          className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-xl border border-white/25 bg-white/15 hover:bg-white/25 text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Atur link</span>
        </button>
      )}
    </div>
  );
}
