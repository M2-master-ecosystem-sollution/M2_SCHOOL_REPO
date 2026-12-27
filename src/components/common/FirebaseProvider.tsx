/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Firebase Auth Readiness Provider & Cross-Device Cloud Sync
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../../lib/firebase';
import { FirebaseCloudSync } from '../../core/firebase-cloud-sync';
import { useM2Core } from '../../hooks/useM2Core';

interface FirebaseContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  cloudSyncActive: boolean;
  lastSyncedAt: string | null;
  signInWithGoogle: () => Promise<{ user: User; idToken: string }>;
  signOutFirebase: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  firebaseUser: null,
  authReady: false,
  cloudSyncActive: false,
  lastSyncedAt: null,
  signInWithGoogle: async () => {
    throw new Error('FirebaseProvider not mounted');
  },
  signOutFirebase: async () => {},
});

export const useFirebase = () => useContext(FirebaseContext);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTenant, userSession } = useM2Core();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const cloudSyncActive = Boolean(authReady && firebaseUser && firebaseUser.emailVerified);

  useEffect(() => {
    if (!cloudSyncActive || !firebaseUser || !userSession) return;
    const sync = FirebaseCloudSync.getInstance();

    void sync
      .syncUserProfile({
        displayName: userSession.fullName || firebaseUser.displayName || 'M2 User',
        role: userSession.role,
        tenantId: activeTenant.id,
        email: firebaseUser.email || userSession.email,
        photoUrl: firebaseUser.photoURL || undefined,
      })
      .then(() => {
        setLastSyncedAt(new Date().toISOString());
      })
      .catch(() => {});

    const unsub = sync.subscribeTenantCollections(activeTenant.id, {
      onStudents: () => setLastSyncedAt(new Date().toISOString()),
      onFees: () => setLastSyncedAt(new Date().toISOString()),
      onAttendance: () => setLastSyncedAt(new Date().toISOString()),
    });

    return () => unsub();
  }, [cloudSyncActive, firebaseUser?.uid, activeTenant.id, userSession?.id]);

  const signInWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    const idToken = await result.user.getIdToken();
    return { user: result.user, idToken };
  }, []);

  const signOutFirebase = useCallback(async () => {
    await signOut(auth);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        cloudSyncActive,
        lastSyncedAt,
        signInWithGoogle,
        signOutFirebase,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};
