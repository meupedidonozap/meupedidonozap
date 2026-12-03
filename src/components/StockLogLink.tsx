import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { StockLogEntry } from '@/lib/stockLog';

const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };

/** Link "Log do pedido": só aparece quando o pedido teve item removido ou quantidade reduzida. */
export default function StockLogLink({ log, label, className = '' }: { log?: unknown; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const entries = (Array.isArray(log) ? log : []) as StockLogEntry[];
  if (!entries.length) return null;
  return (
    <>
      <button type="button" className={`text-left text-sm italic text-destructive underline underline-offset-2 ${className}`}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        Log do pedido ({entries.length})
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl flex-col rounded-lg" onClick={(e) => e.stopPropagation()}>
          <DialogHeader className="pr-6 text-left">
            <DialogTitle>Log do pedido{label ? ` ${label}` : ''}</DialogTitle>
            <DialogDescription>Itens que saíram do carrinho ou tiveram a quantidade reduzida antes de o pedido ser gravado.</DialogDescription>
          </DialogHeader>
          <ul aria-label="Ocorrências do pedido" className="min-h-0 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {entries.map((e, i) => (
              <li key={i} className="space-y-1 p-3 text-sm">
                <p className="break-words font-medium">{e.code ? `${e.code} — ` : ''}{e.name}</p>
                <p className="text-destructive">
                  {e.action === 'reduzido'
                    ? `Quantidade reduzida de ${e.requested} para ${e.kept}`
                    : `Removido — quantidade pedida: ${e.requested}`} · {e.reason}
                </p>
                <p className="text-xs text-muted-foreground">{[when(e.at), e.where, e.by].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
