import { create } from 'zustand';
import {
  onAuthStateChanged,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from '../services/firebase';
import { apiClient } from '../services/api';
import type { DbUser, Membership, Organization } from '../types/api';

// Firebase errors look like "Firebase: Error (auth/invalid-credential)."; show something readable instead.
const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'No account found with that email.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
};

const authErrorMessage = (err: unknown, fallback: string): string => {
  const { code, message } = (err ?? {}) as { code?: string; message?: string };
  return (code && FIREBASE_MESSAGES[code]) || message || fallback;
};

interface AuthState {
  user: User | null;
  dbUser: DbUser | null;
  activeRole: 'candidate' | 'recruiter';
  activeOrganization: Organization | null;
  organizations: Membership[];
  loading: boolean;
  error: string | null;
  isSuperAdmin: boolean;
  isOrgAdmin: boolean;
  isOrgOwner: boolean;
  setUser: (user: User | null) => void;
  setDbUser: (dbUser: DbUser | null) => void;
  setActiveRole: (role: 'candidate' | 'recruiter') => void;
  setActiveOrganization: (org: Organization | null) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchDbUser: () => Promise<void>;
  fetchOrganizations: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  dbUser: null,
  activeRole: 'candidate',
  activeOrganization: null,
  organizations: [],
  loading: true,
  error: null,
  isSuperAdmin: false,
  isOrgAdmin: false,
  isOrgOwner: false,

  setUser: (user) => set({ user, loading: false }),
  setDbUser: (dbUser) => set({ dbUser }),
  setActiveRole: (role) => set({ activeRole: role }),
  setActiveOrganization: (org) => set({ activeOrganization: org }),
  setError: (error) => set({ error }),
  clearError: () => set({ error: null }),

  login: async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      set({ error: authErrorMessage(err, 'Failed to login') });
      throw err;
    }
  },

  register: async (email, password, fullName) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);

      // Update Firebase Profile
      await updateProfile(userCredential.user, { displayName: fullName });

      // Sync to PostgreSQL Backend
      await apiClient.post('/api/auth/sync', {
        firebase_uid: userCredential.user.uid,
        name: fullName,
        email: email
      });

    } catch (err) {
      set({ error: authErrorMessage(err, 'Failed to register') });
      throw err;
    }
  },

  loginWithGoogle: async () => {
    try {
      const provider = new GoogleAuthProvider();
      const userCredential = await signInWithPopup(auth, provider);

      // Sync to PostgreSQL Backend
      await apiClient.post('/api/auth/sync', {
        firebase_uid: userCredential.user.uid,
        name: userCredential.user.displayName || '',
        email: userCredential.user.email || ''
      });

    } catch (err) {
      set({ error: authErrorMessage(err, 'Failed to authenticate with Google') });
      throw err;
    }
  },

  resetPassword: async (email) => {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      // Don't reveal whether an account exists for this email.
      if ((err as { code?: string }).code === 'auth/user-not-found') return;
      set({ error: authErrorMessage(err, 'Could not send the reset email') });
      throw err;
    }
  },

  logout: async () => {
    await signOut(auth);
    // Clear everything tied to the previous account so the next sign-in starts fresh.
    set({
      user: null,
      dbUser: null,
      activeRole: 'candidate',
      activeOrganization: null,
      organizations: [],
      isSuperAdmin: false,
      isOrgAdmin: false,
      isOrgOwner: false,
    });
  },

  fetchDbUser: async () => {
    try {
      const response = await apiClient.get('/api/auth/me');
      set({ dbUser: response.data, isSuperAdmin: response.data?.is_super_admin === true });
      await get().fetchOrganizations();
    } catch (err) {
      if ((err as { response?: { status?: number } }).response?.status === 404) {
        const user = get().user;
        if (user) {
          try {
            const syncRes = await apiClient.post('/api/auth/sync', {
              firebase_uid: user.uid,
              name: user.displayName || user.email?.split('@')[0] || 'User',
              email: user.email || ''
            });
            set({ dbUser: syncRes.data });
            await get().fetchOrganizations();
            return;
          } catch (syncErr) {
            console.error("Failed to auto-sync user", syncErr);
          }
        }
      }
      console.error("Failed to fetch dbUser", err);
      set({ dbUser: null });
    }
  },

  fetchOrganizations: async () => {
    try {
      const response = await apiClient.get('/api/organizations/my');
      const orgs: Membership[] = response.data;
      // Keep the same organization selected but use its fresh data (e.g. after a rename);
      // fall back to the first one if it no longer exists (deleted or removed from it).
      const currentId = get().activeOrganization?.id;
      const active = orgs.find((m) => m.organization.id === currentId) ?? orgs[0];
      set({ organizations: orgs, activeOrganization: active?.organization ?? null });
    } catch (err) {
      console.error("Failed to fetch organizations", err);
      set({ organizations: [], isOrgAdmin: false, isOrgOwner: false });
    }
  }
}));

// Setup a subscriber to recalculate isOrgAdmin when activeOrganization or organizations change
useAuthStore.subscribe((state) => {
  if (state.activeOrganization && state.organizations.length > 0) {
    const activeId = state.activeOrganization.id;
    const membership = state.organizations.find((m) => m.organization?.id === activeId);
    const isOwner = membership?.role === 'owner';
    const isAdmin = isOwner || membership?.role === 'admin';

    if (state.isOrgOwner !== isOwner) {
      useAuthStore.setState({ isOrgOwner: isOwner });
    }
    if (state.isOrgAdmin !== isAdmin) {
      useAuthStore.setState({ isOrgAdmin: isAdmin });
    }
  } else if (state.isOrgAdmin || state.isOrgOwner) {
    useAuthStore.setState({ isOrgAdmin: false, isOrgOwner: false });
  }
});

// Initialize auth listener
onAuthStateChanged(auth, async (user) => {
  useAuthStore.getState().setUser(user);
  if (user) {
    await useAuthStore.getState().fetchDbUser();
  } else {
    useAuthStore.getState().setDbUser(null);
  }
});
