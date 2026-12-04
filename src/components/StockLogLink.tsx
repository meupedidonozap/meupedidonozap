import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { itemChanges, piecesLabel } from '@/lib/stockLog';

/** Link "Log do pedido": itens que o sistema removeu ou diminuiu ao recalcular um pedido salvo em edição. */
export default function StockLogLink({ diff, label, className = '' }: { diff?: unknown; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const rows = itemChanges(diff);
  if (!rows.length) return null;
  return (
    <>
      <button type="button" className={`text-left text-sm italic text-destructive underline underline-offset-2 ${className}`}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        Log do pedido ({rows.length})
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl flex-col rounded-lg" onClick={(e) => e.stopPropagation()}>
          <DialogHeader className="pr-6 text-left">
            <DialogTitle>Log do pedido{label ? ` ${label}` : ''}</DialogTitle>
            <DialogDescription>Itens que o sistema removeu ou diminuiu ao recalcular o pedido na edição: quantidade original x quantidade enviada.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto rounded-md border border-border">
            <table aria-label="Alterações do pedido" className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="p-2 font-medium">Produto</th>
                  <th className="whitespace-nowrap p-2 text-right font-medium">QTD Orig</th>
                  <th className="whitespace-nowrap p-2 text-right font-medium">QTD Env</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r, i) => (
                  <tr key={`${r.code}-${i}`}>
                    <td className="break-words p-2"><span className="font-medium">{r.code}</span>{r.code && r.name ? ' - ' : ''}{r.name}</td>
                    <td className="whitespace-nowrap p-2 text-right">{piecesLabel(r.orig)}</td>
                    <td className={`whitespace-nowrap p-2 text-right font-semibold ${r.sent < r.orig ? 'text-destructive' : 'text-primary'}`}>{piecesLabel(r.sent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
