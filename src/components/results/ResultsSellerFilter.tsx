import { ChevronDown, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toggleResultsSeller, type ResultsSellerSelection } from '@/lib/resultsSellerSelection';

interface Props {
  sellers: { code: string; name: string }[];
  selection: ResultsSellerSelection;
  onChange: (selection: ResultsSellerSelection) => void;
  allLabel: string;
}

export function ResultsSellerFilter({ sellers, selection, onChange, allLabel }: Props) {
  const selected = sellers.filter(s => selection?.includes(s.code.trim().replace(/^0+(?=\d)/, '')));
  const label = selection === null ? allLabel : selected.length === 1
    ? `${selected[0].code} - ${selected[0].name}` : `${selected.length} representantes selecionados`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label={`Representantes: ${label}`} className="w-full justify-between gap-2 font-normal sm:w-80">
          <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-2">
        <label className="flex cursor-pointer items-center gap-2 rounded-sm p-2 hover:bg-accent">
          <Checkbox checked={selection === null} onCheckedChange={() => onChange(null)} />
          <span className="text-sm">{allLabel}</span>
        </label>
        <div className="max-h-64 overflow-y-auto border-t pt-1">
          {sellers.map(s => (
            <label key={s.code} className="flex cursor-pointer items-center gap-2 rounded-sm p-2 hover:bg-accent">
              <Checkbox checked={selection?.includes(s.code.trim().replace(/^0+(?=\d)/, '')) ?? false}
                onCheckedChange={() => onChange(toggleResultsSeller(selection, s.code))} />
              <span className="min-w-0 break-words text-sm">{s.code} - {s.name}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}