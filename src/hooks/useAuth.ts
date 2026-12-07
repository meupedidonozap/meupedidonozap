import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User } from '@supabase/supabase-js';
import { resolveSessionUser, resolveVerifiedUser, storedAuthUser } from '@/lib/authSession';

export function useAuth() {
  // A conta gravada no aparelho vale desde a abertura: sem sinal a conferência no servidor pode levar
  // dezenas de segundos, e o usuário não fica esperando nem é tratado como desconectado.
  const [user, setUser] = useState<User | null>(() => storedAuthUser());
  const [loading, setLoading] = useState(() => !storedAuthUser());

  useEffect(() => {
    let active = true;
    let sessionRevision = 0;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      sessionRevision += 1;
      if (!active) return;
      // Sem internet o token vencido não renova e a sessão chega vazia: só sair desconecta.
      setUser(resolveSessionUser(event, session?.user ?? null, storedAuthUser()));
      setLoading(false);
    });

    const requestedRevision = sessionRevision;
    const applyInitial = (user: User | null, error: unknown) => {
      // A delayed initial lookup must not undo a later login/logout/account switch.
      if (!active || requestedRevision !== sessionRevision) return;
      // Servidor inalcançável não é sessão inválida: mantém a conta gravada no aparelho.
      setUser(resolveVerifiedUser(user ?? null, error, storedAuthUser()));
      setLoading(false);
    };
    supabase.auth.getUser().then(({ data, error }) => applyInitial(data?.user ?? null, error), error => applyInitial(null, error));

    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const signUp = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) return { user: null, hasSession: false, error };

    // With auto-confirm enabled, session is returned immediately.
    // Wait for onAuthStateChange to propagate.
    if (data?.session) {
      // Give onAuthStateChange time to fire and update the user state
      await new Promise<void>((resolve) => {
        const checkInterval = setInterval(() => {
          // We can't read React state here, so just wait a reasonable time
          clearInterval(checkInterval);
          resolve();
        }, 600);
      });
    }

    return { user: data?.user ?? null, hasSession: !!data?.session, error: null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return { user, loading, signUp, signIn, signOut };
}
