import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Loader2, LogOut, RefreshCw, Search, Wifi } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/hooks/useAuth';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  type ConnectedFilter,
  type ConnectedSort,
  type ConnectedUser,
  canDisconnect,
  deviceLabel,
  isActiveNow,
  matchesConnectedFilter,
  matchesConnectedSearch,
  relativeTime,
  roleLabel,
  sortByLastActivity,
} from '@/lib/connectedUsers';

const FILTERS: { value: ConnectedFilter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'equipe', label: 'Equipe' },
  { value: 'clientes', label: 'Clientes' },
];

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export default function ConnectedUsersTab({ storeId }: { storeId: string }) {
  const [filter, setFilter] = useState<ConnectedFilter>('todos');
  const [onlyActive, setOnlyActive] = useState(false);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<ConnectedUser | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const sort: ConnectedSort = searchParams.get('ordem') === 'antigos' ? 'antigos' : 'recentes';
  const toggleSort = () => setSearchParams(prev => {
    const next = new URLSearchParams(prev);
    if (sort === 'recentes') next.set('ordem', 'antigos'); else next.delete('ordem');
    return next;
  }, { replace: true });
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const disconnect = useMutation({
    mutationFn: async (person: ConnectedUser) => {
      const { error } = await supabase.rpc('store_disconnect_user', { p_store_id: storeId, p_user_id: person.user_id });
      if (error) throw error;
      return person;
    },
    onSuccess: person => {
      toast.success(`${person.name} foi desconectado(a).`);
      queryClient.invalidateQueries({ queryKey: ['store-connected-users', storeId] });
    },
    onError: (err: { code?: string; message?: string }) => {
      toast.error(err?.code === 'P0001' && err.message ? err.message : 'Não foi possível desconectar. Tente de novo.');
    },
    onSettled: () => setTarget(null),
  });

  const { data, isLoading, isFetching, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['store-connected-users', storeId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('store_connected_users', { p_store_id: storeId });
      if (error) throw error;
      return (data ?? []) as ConnectedUser[];
    },
    enabled: !!storeId,
    refetchInterval: 60_000,
    staleTime: 0,
  });

  const now = dataUpdatedAt || Date.now();
  const users = data ?? [];
  const active = useMemo(() => users.filter(u => isActiveNow(u.last_activity, now)), [users, now]);
  const rows = useMemo(
    () => sortByLastActivity(users.filter(u =>
      matchesConnectedFilter(u, filter)
      && matchesConnectedSearch(u, search)
      && (!onlyActive || isActiveNow(u.last_activity, now))), sort),
    [users, filter, search, onlyActive, now, sort],
  );

  const summary = [
    { label: 'Em uso agora', value: active.length },
    { label: 'Equipe conectada', value: users.filter(u => u.kind !== 'cliente').length },
    { label: 'Clientes conectados', value: users.filter(u => u.kind === 'cliente').length },
  ];

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><Wifi className="h-5 w-5" /> Conectados</CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Atualizar
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {summary.map(item => (
            <div key={item.label} className="rounded-lg border bg-muted/40 p-3">
              <p className="text-2xl font-semibold tabular-nums">{item.value}</p>
              <p className="text-xs text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map(f => (
            <Button key={f.value} size="sm" variant={filter === f.value ? 'default' : 'outline'} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label}
            </Button>
          ))}
          <Button size="sm" variant={onlyActive ? 'default' : 'outline'} aria-pressed={onlyActive} onClick={() => setOnlyActive(v => !v)}>
            Só em uso agora
          </Button>
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Pesquisar conectados" placeholder="Nome ou código do cliente" value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          “Em uso agora” mostra quem abriu o sistema na última hora. Os demais estão com a entrada guardada no aparelho e não precisam digitar a senha de novo.
          {' '}{sort === 'recentes' ? 'Lista ordenada pelo último acesso: quem está há mais tempo sem usar fica no final.' : 'Lista ordenada pelo último acesso: quem está há mais tempo sem usar aparece primeiro.'}
        </p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : error ? (
          <p className="py-8 text-center text-sm text-destructive">Não foi possível carregar a lista de conectados. Toque em Atualizar para tentar de novo.</p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Ninguém encontrado com esse filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead aria-sort={sort === 'recentes' ? 'descending' : 'ascending'}>
                    <Button
                      variant="ghost" size="sm" className="-ml-3 h-8 whitespace-nowrap"
                      onClick={toggleSort}
                      aria-label={sort === 'recentes' ? 'Último acesso: mais recentes primeiro. Tocar para ver os mais antigos primeiro' : 'Último acesso: mais antigos primeiro. Tocar para ver os mais recentes primeiro'}
                    >
                      Último acesso
                      {sort === 'recentes' ? <ArrowDown className="ml-1 h-4 w-4" /> : <ArrowUp className="ml-1 h-4 w-4" />}
                    </Button>
                  </TableHead>
                  <TableHead>Conectado desde</TableHead>
                  <TableHead>Aparelho</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(u => {
                  const inUse = isActiveNow(u.last_activity, now);
                  return (
                    <TableRow key={u.user_id}>
                      <TableCell>
                        <p className="font-medium">{u.name}</p>
                        {u.customer_code && <p className="text-xs text-muted-foreground">Código {u.customer_code}</p>}
                      </TableCell>
                      <TableCell><Badge variant={u.kind === 'cliente' ? 'outline' : 'secondary'}>{roleLabel(u.role)}</Badge></TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
                          <span className={`h-2.5 w-2.5 rounded-full ${inUse ? 'bg-primary' : 'bg-muted-foreground/40'}`} aria-hidden />
                          {inUse ? 'Em uso agora' : 'Entrada guardada'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">{relativeTime(u.last_activity, now)}</p>
                        <p className="text-xs text-muted-foreground">{dateTime.format(new Date(u.last_activity))}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{dateTime.format(new Date(u.connected_since))}</TableCell>
                      <TableCell className="text-sm">
                        {deviceLabel(u.user_agent)}
                        {u.session_count > 1 && <span className="text-xs text-muted-foreground"> · {u.session_count} entradas</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        {canDisconnect(u, currentUser?.id) && (
                          <Button variant="outline" size="sm" aria-label={`Desconectar ${u.name}`} onClick={() => setTarget(u)}>
                            <LogOut className="mr-2 h-4 w-4" /> Desconectar
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
      <AlertDialog open={!!target} onOpenChange={open => { if (!open && !disconnect.isPending) setTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desconectar {target?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              A pessoa sai de todos os aparelhos e precisa entrar de novo com usuário e senha. Quem está com o sistema aberto
              sai em até cerca de uma hora. Cadastro, pedidos e carrinho não são alterados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={disconnect.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={disconnect.isPending}
              onClick={e => { e.preventDefault(); if (target) disconnect.mutate(target); }}
            >
              {disconnect.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Desconectar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
