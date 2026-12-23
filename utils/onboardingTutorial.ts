const PENDING_KEY = 'gigseva.onboardingTutorial.pending';

type AsyncStorageLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

let storage: AsyncStorageLike | null | undefined;

/** Loaded lazily: AsyncStorage throws at import time on builds without its native module. */
function getStorage(): AsyncStorageLike | null {
  if (storage !== undefined) return storage;
  try {
    storage = require('@react-native-async-storage/async-storage').default as AsyncStorageLike;
  } catch {
    storage = null;
  }
  return storage;
}

/** Called once, right after a new account is created. */
export async function markOnboardingTutorialPending(): Promise<void> {
  try {
    await getStorage()?.setItem(PENDING_KEY, '1');
  } catch {
    // Tutorial is optional
  }
}

/**
 * Returns true only the first time it is called after sign-up, then clears the flag,
 * so the tour is shown once even if the app is closed partway through.
 */
export async function consumeOnboardingTutorial(): Promise<boolean> {
  try {
    const store = getStorage();
    if (!store) return false;
    if ((await store.getItem(PENDING_KEY)) !== '1') return false;
    await store.removeItem(PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}
