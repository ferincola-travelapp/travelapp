"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  setPersistence,
  browserLocalPersistence,
  User,
} from "firebase/auth";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { UserRole, OfficialBusinessUnit } from "@/lib/permissions";

export type { UserRole };

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: UserRole;
  allowedUnits?: OfficialBusinessUnit[];
  allowedSectors?: string[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sessionSynced: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const SUPER_ADMIN_EMAILS = ["fernando@travelapp.ar", "ferincola@gmail.com"];

function normalizeRoleValue(rawRole?: unknown): UserRole | null {
  const r = String(rawRole || "").trim().toLowerCase();
  if (r === "super_admin" || r === "superadmin" || r === "admin_global") return "super_admin";
  if (r === "admin") return "admin";
  if (r === "operator" || r === "operador") return "operator";
  if (r === "viewer") return "viewer";
  return null;
}

function deriveRole(user: User): UserRole {
  if (user.email && SUPER_ADMIN_EMAILS.includes(user.email.toLowerCase())) {
    return "super_admin";
  }
  return "viewer";
}

async function syncServerSessionCookie(firebaseUser: User | null): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    if (!firebaseUser) {
      await fetch("/api/auth/session", { method: "DELETE" });
      return false;
    }
    const idToken = await firebaseUser.getIdToken();
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return Boolean(data?.ok && data?.isStaff);
  } catch (err) {
    console.warn("[AuthContext] Error syncing server session cookie:", err);
    return false;
  }
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionSynced, setSessionSynced] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPersistence(auth, browserLocalPersistence).catch((err) => {
        console.warn("Could not set local persistence:", err);
      });
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        let role: UserRole = deriveRole(firebaseUser);
        let active = true;
        let displayName = firebaseUser.displayName || "Usuario";
        let allowedUnits: OfficialBusinessUnit[] = [];
        let allowedSectors: string[] = [];

        try {
          const normalizedEmail = (firebaseUser.email || "").trim().toLowerCase();
          if (normalizedEmail) {
            const q = query(collection(db, "staff_users"), where("email", "==", normalizedEmail));
            const snap = await getDocs(q);
            if (!snap.empty) {
              const data = snap.docs[0].data();
              const normalized = normalizeRoleValue(data.role);
              if (role !== "super_admin" && normalized) {
                role = normalized;
              }
              active = data.active !== undefined ? data.active : true;
              displayName = data.name || displayName;
              allowedUnits = Array.isArray(data.allowedUnits) ? data.allowedUnits : [];
              allowedSectors = Array.isArray(data.allowedSectors) ? data.allowedSectors : [];
            }
          }

          if (role === "viewer") {
            const userDocSnap = await getDoc(doc(db, "users", firebaseUser.uid)).catch(() => null);
            if (userDocSnap?.exists()) {
              const uData = userDocSnap.data();
              if (uData.isAdmin === true || uData.is_owner === true) {
                role = "admin";
              } else {
                const uRole = normalizeRoleValue(uData.role || uData.rol);
                if (uRole) role = uRole;
              }
            }
          }
        } catch (err) {
          console.error("Error looking up user profile in Firestore:", err);
        }

        if (!active) {
          await signOut(auth);
          setUser(null);
          setSessionSynced(false);
          localStorage.removeItem("travelapp_session_user");
          await syncServerSessionCookie(null);
          alert("Tu cuenta ha sido desactivada por el administrador.");
        } else {
          const authUserData: AuthUser = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName,
            role,
            allowedUnits,
            allowedSectors,
          };
          const synced = await syncServerSessionCookie(firebaseUser);
          setSessionSynced(synced);
          setUser(authUserData);
          localStorage.setItem("travelapp_session_user", JSON.stringify(authUserData));
        }
      } else {
        setUser(null);
        setSessionSynced(false);
        localStorage.removeItem("travelapp_session_user");
        await syncServerSessionCookie(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    await setPersistence(auth, browserLocalPersistence);
    const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    const synced = await syncServerSessionCookie(cred.user);
    setSessionSynced(synced);
    if (!synced) {
      throw new Error("SESSION_SYNC_FAILED");
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setSessionSynced(false);
    localStorage.removeItem("travelapp_session_user");
    await syncServerSessionCookie(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, sessionSynced, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an <AuthProvider>");
  }
  return context;
}
