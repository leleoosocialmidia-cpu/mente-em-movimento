import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { SupabaseRepository } from '../data/supabase-repository.ts';
import type { Profile, Repository } from '../data/types.ts';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase.ts';
import { DailyService } from '../services/daily-service.ts';
import { palettes, type Palette } from '../ui/theme.ts';

const DEMO_FLAG = 'mente-em-movimento.demo-active';

// A condição precisa ficar literal aqui: o Metro só elimina o import(), e com ele conteúdo e gabaritos,
// quando ela vira constante no build. A prova é `npm run check:bundle`.
async function loadDemoRepo(): Promise<Repository | null> {
  if (process.env.EXPO_PUBLIC_DEMO === '1') {
    const { LocalRepository } = await import('../data/local-repository.ts');
    return new LocalRepository(AsyncStorage);
  }
  return null;
}

interface AppState {
  ready: boolean;
  loadError: string | null;
  repo: Repository | null;
  service: DailyService | null;
  profile: Profile | null;
  session: Session | null;
  colors: Palette;
  scheme: 'light' | 'dark';
  startDemo(): Promise<void>;
  signOut(): Promise<void>;
  reloadProfile(): Promise<void>;
  updateProfile(patch: Partial<Profile>): Promise<void>;
  /** Incrementa quando algo muda e as telas devem recarregar dados. */
  version: number;
  bump(): void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [demoRepo, setDemoRepo] = useState<Repository | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      if ((await AsyncStorage.getItem(DEMO_FLAG)) === '1') setDemoRepo(await loadDemoRepo().catch(() => null));
      if (isSupabaseConfigured) {
        const db = getSupabase();
        const { data } = await db.auth.getSession();
        setSession(data.session);
        unsub = db.auth.onAuthStateChange((_e, s) => setSession(s)).data.subscription.unsubscribe;
      }
      setReady(true);
    })();
    return () => unsub?.();
  }, []);

  // Depende só do id: renovação de token / foco da aba geram novos objetos de sessão sem trocar o usuário.
  const userId = session?.user.id;
  const repo = useMemo<Repository | null>(() => {
    if (userId && isSupabaseConfigured) return new SupabaseRepository(getSupabase(), userId);
    return demoRepo;
  }, [userId, demoRepo]);
  const service = useMemo(() => (repo ? new DailyService(repo) : null), [repo]);

  const reloadProfile = useCallback(async () => {
    setProfile(repo ? await repo.getProfile() : null);
  }, [repo]);

  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    Promise.resolve().then(reloadProfile).then(
      () => setLoadError(null),
      async (e: Error) => {
        // Sessão de uma conta que não existe mais (excluída/banco recriado): sai em vez de travar.
        if (userId && (await getSupabase().auth.getUser()).error) await getSupabase().auth.signOut({ scope: 'local' });
        else setLoadError(e.message);
      },
    );
  }, [reloadProfile, userId]);

  const scheme: 'light' | 'dark' =
    profile?.theme && profile.theme !== 'system' ? profile.theme : system === 'dark' ? 'dark' : 'light';

  const value: AppState = {
    ready: ready && (!repo || profile !== null || loadError !== null),
    loadError,
    repo,
    service,
    profile,
    session,
    scheme,
    colors: palettes[scheme],
    version,
    bump: () => setVersion((v) => v + 1),
    async startDemo() {
      const local = await loadDemoRepo();
      await AsyncStorage.setItem(DEMO_FLAG, '1');
      setDemoRepo(local);
    },
    async signOut() {
      await AsyncStorage.removeItem(DEMO_FLAG);
      setDemoRepo(null);
      setProfile(null);
      if (session) await getSupabase().auth.signOut();
    },
    reloadProfile,
    async updateProfile(patch) {
      if (!repo) return;
      setProfile(await repo.updateProfile(patch));
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp fora do AppProvider');
  return v;
}
