import { BookOpenCheck } from 'lucide-react';

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`grid size-8 place-items-center rounded-lg ${inverted ? 'bg-white text-zinc-900' : 'bg-zinc-900 text-white'}`}>
        <BookOpenCheck className="size-4.5" strokeWidth={2.2} />
      </span>
      <span className={`text-[17px] font-semibold tracking-tight ${inverted ? 'text-white' : 'text-zinc-900'}`}>Sourced</span>
    </div>
  );
}
