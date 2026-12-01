import React from 'react';
import { LineBadge } from '../types';

const METRO_COLORS: Record<string, string> = {
  U1: 'bg-[#E20A16] text-white border-[#ff4d57]/30',
  U2: 'bg-[#A762A3] text-white border-[#c98bc5]/30',
  U3: 'bg-[#EF7C00] text-white border-[#ffa94d]/30',
  U4: 'bg-[#009640] text-white border-[#34d378]/30',
  U5: 'bg-[#008E9B] text-white border-[#38d3e0]/30',
  U6: 'bg-[#9D6830] text-white border-[#c89258]/30',
};

export function getLineColorClasses(lineStr: string, category?: LineBadge['category']): string {
  const upper = lineStr.trim().toUpperCase();
  if (METRO_COLORS[upper]) {
    return METRO_COLORS[upper];
  }
  if (category === 'sbahn' || /^S\d+/.test(upper)) {
    return 'bg-[#0066B3] text-white border-sky-400/30';
  }
  if (category === 'tram' || /^([1-9]\d?|D|O|WLB)$/.test(upper)) {
    return 'bg-[#C8102E] text-white border-red-400/30';
  }
  if (category === 'bus' || /^\d+[AB]$/.test(upper) || /^N\d+/.test(upper)) {
    return 'bg-[#1D3557] text-sky-100 border-sky-400/25';
  }
  if (category === 'train') {
    return 'bg-zinc-700 text-zinc-100 border-zinc-500/40';
  }
  return 'bg-zinc-800 text-zinc-200 border-zinc-700';
}

interface LinePillProps {
  number: string;
  category?: LineBadge['category'];
  direction?: string;
  compact?: boolean;
}

export const LinePill: React.FC<LinePillProps> = ({
  number,
  category,
  direction,
  compact = false,
}) => {
  const colorClasses = getLineColorClasses(number, category);

  return (
    <span className="inline-flex items-center gap-1.5 max-w-full">
      <span
        className={`inline-flex items-center justify-center font-bold tracking-tight border rounded-md shadow-xs tabular-nums shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[11px] leading-none' : 'px-2 py-0.5 text-xs'
        } ${colorClasses}`}
      >
        {number}
      </span>
      {direction && !compact && (
        <span className="text-xs text-zinc-400 truncate max-w-[140px]" title={direction}>
          {direction}
        </span>
      )}
    </span>
  );
};
