import { useRef, useState, type MouseEvent } from 'react';
import { Landmark, Wifi } from 'lucide-react';
import { CARD_STYLE_OPTIONS } from '@/lib/bankOptions';
import { formatAccountNumber } from '@/lib/accountNumber';
import type { CardStyle } from '@/types/bank';

interface BankCardVisualProps {
  holder: string;
  accountNumber: string | null;
  style: CardStyle;
  className?: string;
}

const REST_TRANSFORM = 'rotateX(0deg) rotateY(0deg)';

export function BankCardVisual({ holder, accountNumber, style, className = '' }: BankCardVisualProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState(REST_TRANSFORM);
  const option = CARD_STYLE_OPTIONS.find((item) => item.value === style) ?? CARD_STYLE_OPTIONS[0];

  const handleMove = (event: MouseEvent<HTMLDivElement>) => {
    const element = cardRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const offsetX = (event.clientX - rect.left) / rect.width - 0.5;
    const offsetY = (event.clientY - rect.top) / rect.height - 0.5;
    setTransform(`rotateX(${(-offsetY * 14).toFixed(2)}deg) rotateY(${(offsetX * 16).toFixed(2)}deg)`);
  };

  return (
    <div className={`[perspective:1100px] ${className}`}>
      <div
        ref={cardRef}
        onMouseMove={handleMove}
        onMouseLeave={() => setTransform(REST_TRANSFORM)}
        style={{ transform }}
        className={`relative aspect-[1.586/1] w-full cursor-pointer overflow-hidden rounded-2xl p-6 shadow-2xl shadow-slate-900/30 ring-1 ring-white/20 transition-transform duration-200 ease-out [transform-style:preserve-3d] ${option.surface} ${option.ink}`}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/0 via-white/25 to-white/0" aria-hidden />
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <div className="relative flex h-full flex-col justify-between [transform:translateZ(28px)]">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Landmark className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-sm font-bold tracking-wide">Eagle FCU</span>
            </div>
            <Wifi className="h-5 w-5 rotate-90 opacity-80" aria-hidden />
          </div>
          <div className="space-y-4">
            <div className="h-9 w-12 rounded-md bg-gradient-to-br from-yellow-100 via-amber-200 to-yellow-500 shadow-inner" aria-hidden />
            <p className="font-mono text-lg tracking-[0.2em] sm:text-xl">{formatAccountNumber(accountNumber)}</p>
          </div>
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] opacity-70">Card holder</p>
              <p className="truncate text-sm font-semibold uppercase tracking-wide">{holder}</p>
            </div>
            <p className="text-sm font-bold italic tracking-wider opacity-90">VISA</p>
          </div>
        </div>
      </div>
    </div>
  );
}
