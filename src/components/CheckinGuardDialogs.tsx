import { Loader2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatDistance } from '@/lib/checkinPolicy';

interface Props {
  /** Cliente sem coordenada salva: a posição atual será gravada como ponto do cliente. */
  firstPoint: { name: string; lat: number; lng: number } | null;
  saving: boolean;
  onConfirmFirstPoint: () => void;
  onCancelFirstPoint: () => void;
  /** Cliente com coordenada salva e usuário fora do raio: avisa, permite continuar, registra no log e atualiza o ponto. */
  outOfRange: { name: string; distance: number } | null;
  outOfRangeSaving: boolean;
  radius: number;
  onConfirmOutOfRange: () => void;
  onCancelOutOfRange: () => void;
  /** Loja com bloqueio ligado: o check-in fora do raio não é registrado. */
  blocked: { name: string; distance: number } | null;
  onCloseBlocked: () => void;
  /** O vendedor já tem um check-in aberto: "Sim" abre o encerramento dele, "Não" só fecha o aviso. */
  openVisit?: { name: string; since: string } | null;
  onFinishOpenVisit?: () => void;
  onCloseOpenVisit?: () => void;
}

export default function CheckinGuardDialogs({
  firstPoint, saving, onConfirmFirstPoint, onCancelFirstPoint,
  outOfRange, outOfRangeSaving, radius, onConfirmOutOfRange, onCancelOutOfRange, blocked, onCloseBlocked,
  openVisit, onFinishOpenVisit, onCloseOpenVisit,
}: Props) {
  return (
    <>
      <AlertDialog open={!!firstPoint} onOpenChange={(o) => { if (!o && !saving) onCancelFirstPoint(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ATENÇÃO</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>Esta é a coordenada que será gravada no sistema para o próximo Checkin, deseja Continuar?</p>
                {firstPoint && (
                  <p className="rounded-md border bg-muted/40 p-2 text-foreground">
                    <b>{firstPoint.name}</b><br />
                    {firstPoint.lat.toFixed(6)}, {firstPoint.lng.toFixed(6)}{' '}
                    <a
                      className="underline"
                      href={`https://www.google.com/maps?q=${firstPoint.lat},${firstPoint.lng}`}
                      target="_blank" rel="noreferrer"
                    >Ver no mapa</a>
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={saving} onClick={(e) => { e.preventDefault(); onConfirmFirstPoint(); }}>
              {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Continuar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!outOfRange} onOpenChange={(o) => { if (!o && !outOfRangeSaving) onCancelOutOfRange(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ATENÇÃO: check-in fora do raio</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                {outOfRange && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-foreground">
                    Você está a <b>{formatDistance(outOfRange.distance)}</b> do ponto registrado de <b>{outOfRange.name}</b>.
                    O limite é de <b>{radius} m</b>.
                  </p>
                )}
                <p>O check-in será permitido, mas ficará registrado no log de Alterações de localização, e o ponto do cliente no mapa será atualizado para a sua posição atual. Deseja continuar?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={outOfRangeSaving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={outOfRangeSaving} onClick={(e) => { e.preventDefault(); onConfirmOutOfRange(); }}>
              {outOfRangeSaving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Fazer check-in
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!blocked} onOpenChange={(o) => { if (!o) onCloseBlocked(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Check-in bloqueado: fora do raio</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                {blocked && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-foreground">
                    Você está a <b>{formatDistance(blocked.distance)}</b> do ponto registrado de <b>{blocked.name}</b>.
                    O check-in só é permitido a até <b>{radius} m</b> do cliente.
                  </p>
                )}
                <p>Nenhuma visita foi registrada. Vá até o local do cliente e tente novamente. Se o ponto do cliente estiver errado, peça a correção ao administrador.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={onCloseBlocked}>Entendi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!openVisit} onOpenChange={(o) => { if (!o) onCloseOpenVisit?.(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem um check-in aberto</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                {openVisit && (
                  <p className="rounded-md border bg-muted/40 p-3 text-foreground">
                    <b>{openVisit.name}</b><br />
                    Entrada em {new Date(openVisit.since).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                )}
                <p>Não é possível fazer dois check-ins ao mesmo tempo. Deseja finalizar o check-in aberto?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Não</AlertDialogCancel>
            <AlertDialogAction onClick={() => onFinishOpenVisit?.()}>Sim</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
