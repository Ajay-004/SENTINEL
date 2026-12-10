import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { auth } from "../config/firebaseClient";
import { api } from "../lib/api";

const AuthContext = createContext(null);

const ADMIN_EMAILS = (import.meta.env.VITE_ADMIN_EMAILS || "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

function isAdminEmail(email) {
  return Boolean(email && ADMIN_EMAILS.includes(email.toLowerCase()));
}

function toIso(value) {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  return null;
}

function normalizeProfile(firebaseUser, data = {}) {
  return {
    uid: data.uid || firebaseUser.uid,
    email: data.email || firebaseUser.email || null,
    name:
      data.name ||
      data.username ||
      firebaseUser.displayName ||
      (firebaseUser.email || "Employee").split("@")[0],
    role: data.role === "admin" || isAdminEmail(firebaseUser.email) ? "admin" : "employee",
    department: data.department ?? null,
    empId: data.empId ?? null,
    phone: data.phone ?? null,
    active: data.active !== false,
    permissions: data.permissions ?? [],
    createdAt: toIso(data.createdAt),
  };
}

async function loadProfile(details) {
  if (details && Object.keys(details).length > 0) {
    await api("/api/auth/register", { method: "POST", body: details });
  }
  const data = await api("/api/auth/me");
  return normalizeProfile(auth.currentUser, data);
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setVerifying(false);
        setLoading(false);
        return;
      }
      setVerifying(true);
      try {
        const nextProfile = await loadProfile();
        setProfile(nextProfile);
        setError("");
      } catch (caught) {
        setProfile(null);
        setError(caught.message || "Unable to load your profile from the server.");
      } finally {
        setVerifying(false);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  async function login(email, password) {
    setError("");
    await signInWithEmailAndPassword(auth, email.trim(), password);
    const nextProfile = await loadProfile();
    setProfile(nextProfile);
    return nextProfile;
  }

  async function loginWithGoogle() {
    setError("");
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
    const nextProfile = await loadProfile();
    setProfile(nextProfile);
    return nextProfile;
  }

  async function signup(details) {
    setError("");
    await createUserWithEmailAndPassword(auth, details.email.trim(), details.password);
    const nextProfile = await loadProfile({
      name: details.name,
      phone: details.phone,
      department: details.department,
      empId: details.empId,
    });
    setProfile(nextProfile);
    return nextProfile;
  }

  async function refreshProfile() {
    if (!auth.currentUser) return null;
    const nextProfile = await loadProfile();
    setProfile(nextProfile);
    setError("");
    return nextProfile;
  }

  async function logout() {
    await signOut(auth);
    setProfile(null);
    setFirebaseUser(null);
  }

  const value = useMemo(
    () => ({
      firebaseUser,
      profile,
      role: profile?.role || "employee",
      isAdmin: profile?.role === "admin",
      loading,
      verifying,
      error,
      login,
      loginWithGoogle,
      signup,
      logout,
      refreshProfile,
      setProfile,
    }),
    [firebaseUser, profile, loading, verifying, error],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
