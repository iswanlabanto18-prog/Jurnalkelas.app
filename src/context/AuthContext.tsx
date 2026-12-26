import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../firebase';
import type { UserProfile, UserRole } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  effectiveRole: UserRole;
  isActualAdmin: boolean;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  authReady: boolean;
  authError: string | null;
  signingIn: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  useEffect(() => {
    void testConnection();
  }, []);

  const ensureProfile = async (user: User): Promise<UserProfile> => {
    const isBootstrappedAdmin =
      Boolean(user.emailVerified) &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const userRef = doc(db, 'users', user.uid);
    let loadedProfile: UserProfile | null = null;
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        loadedProfile = snap.data() as UserProfile;
      } else {
        const role: UserRole = isBootstrappedAdmin ? 'admin' : 'guru';
        const displayName = (user.displayName || user.email?.split('@')[0] || 'Pengguna Sekolah').slice(0, 120);
        await setDoc(userRef, {
          uid: user.uid,
          displayName,
          nip: '',
          role,
          subjectSpecialty: '',
          homeroomClassId: '',
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        loadedProfile = {
          uid: user.uid,
          displayName,
          nip: '',
          role,
          subjectSpecialty: '',
          homeroomClassId: '',
          active: true,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }

    // Store private email contact isolated per Pillar 6
    try {
      const contactRef = doc(db, 'users', user.uid, 'private', 'contact');
      const contactSnap = await getDoc(contactRef);
      if (!contactSnap.exists()) {
        await setDoc(contactRef, {
          uid: user.uid,
          email: (user.email || '').slice(0, 180),
          phone: '',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking if contact doc already exists or restricted
    }

    // Ensure admin marker for bootstrapped admin
    if (isBootstrappedAdmin) {
      try {
        const adminRef = doc(db, 'admins', user.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: user.uid,
            displayName: (user.displayName || 'Administrator').slice(0, 120),
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking; rules also verify bootstrapped email directly
      }
      if (loadedProfile && loadedProfile.role !== 'admin') {
        loadedProfile = { ...loadedProfile, role: 'admin' };
      }
    }

    return loadedProfile!;
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthError(null);
      if (!user) {
        setFirebaseUser(null);
        setProfile(null);
        setPreviewRole(null);
        setAuthReady(true);
        return;
      }
      setFirebaseUser(user);
      try {
        const prof = await ensureProfile(user);
        setProfile(prof);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Gagal memuat profil pengguna.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const loginWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        return;
      }
      if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError('Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      } else if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setAuthError('Domain situs ini belum terdaftar di Firebase Authentication → Authorized domains.');
      } else if (
        code === 'auth/internal-error' ||
        msg.includes('DB_TIMEOUT') ||
        msg.includes('auth/internal-error')
      ) {
        setAuthError(
          'Layanan autentikasi Google/Firebase sedang mengalami batas waktu sementara (DB_TIMEOUT). Ini gangguan sesaat di sisi server—tunggu 5–10 detik lalu klik "Masuk dengan Akun Google" kembali. Jika berulang, muat ulang halaman.'
        );
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setAuthError('Koneksi jaringan ke server login Google terputus. Periksa koneksi internet Anda lalu coba kembali.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    setPreviewRole(null);
    setAuthError(null);
    try {
      await signOut(auth);
    } finally {
      setFirebaseUser(null);
      setProfile(null);
    }
  };

  const refreshProfile = async () => {
    if (!firebaseUser) return;
    const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (snap.exists()) {
      setProfile(snap.data() as UserProfile);
    }
  };

  const isActualAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    (firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
      profile?.role === 'admin');

  const effectiveRole: UserRole =
    isActualAdmin && previewRole ? previewRole : profile?.role || 'guru';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        effectiveRole,
        isActualAdmin,
        previewRole,
        setPreviewRole,
        authReady,
        authError,
        signingIn,
        loginWithGoogle,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
