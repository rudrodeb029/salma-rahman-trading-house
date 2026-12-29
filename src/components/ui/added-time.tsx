import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatClockTime, formatDate, formatTimeAgo } from '@/lib/format';

/**
 * Displays the record date along with a live-updating relative "added time ago" label
 * (e.g., "11:35 AM · 2m ago" for new entries, or "5d ago" for older date-only entries).
 */
export function DateWithTimeAgo({
  date,
  createdAt,
}: {
  date?: string | undefined;
  createdAt?: string | undefined;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const dateLabel = date ? formatDate(date) : '—';
  const timeAgo = nowMs !== null ? formatTimeAgo(createdAt, date, nowMs) : '';
  const clockTime = nowMs !== null ? formatClockTime(createdAt) : '';
  const fullTooltip = createdAt ? new Date(createdAt).toLocaleString() : dateLabel;

  return (
    <div title={fullTooltip} className="leading-tight">
      <div className="whitespace-nowrap">{dateLabel}</div>
      {timeAgo && (
        <div className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-[10px] text-muted-foreground/80">
          <Clock className="h-2.5 w-2.5 shrink-0 opacity-70" />
          <span>{clockTime ? `${clockTime} · ${timeAgo}` : timeAgo}</span>
        </div>
      )}
    </div>
  );
}
