import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi, AuthRequestError, type AuthUser } from "../services/auth";

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  signIn: (input: { email: string; password: string }) => Promise<void>;
  signUp: (input: { username: string; email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi.currentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setUser(null);
        setError(loadError instanceof AuthRequestError && loadError.status === 401
          ? null
          : "Account services are unavailable right now. Please try again later.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const signIn = useCallback(async (input: { email: string; password: string }) => {
    setUser(await authApi.signIn(input));
    setError(null);
  }, []);

  const signUp = useCallback(async (input: { username: string; email: string; password: string }) => {
    setUser(await authApi.signUp(input));
    setError(null);
  }, []);

  const signOut = useCallback(async () => {
    await authApi.signOut();
    setUser(null);
    setError(null);
  }, []);

  const value = useMemo(() => ({ user, loading, error, signIn, signUp, signOut }), [
    user, loading, error, signIn, signUp, signOut,
  ]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
