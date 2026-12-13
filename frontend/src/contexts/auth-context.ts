import { createContext } from "react";
import type { AuthenticatedStaffSession } from "@/types";

export interface AuthContextValue {
  session: AuthenticatedStaffSession | null;
  isLoading: boolean;
  isConfigured: boolean;
  configMessage: string;
  authError: string | null;
  signIn: (
    email: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<AuthenticatedStaffSession>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
