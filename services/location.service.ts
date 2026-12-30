import { Platform } from 'react-native';
import * as Location from 'expo-location';
import i18n from '@/i18n';
import { api } from './api';

export type ResolvedLocation = {
  address: string;
  city: string;
  state: string;
  district: string;
  country: string;
  pincode: string;
  coordinates: [number, number];
};

async function reverseGeocodeGoogle(
  latitude: number,
  longitude: number
): Promise<Omit<ResolvedLocation, 'coordinates'> | null> {
  try {
    const { data } = await api.get<Omit<ResolvedLocation, 'coordinates'>>('/location/reverse', {
      params: { lat: latitude, lng: longitude },
      timeout: 10000,
    });
    return data?.city || data?.address ? data : null;
  } catch {
    return null;
  }
}

async function getWebPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not supported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

const TARGET_ACCURACY_METERS = 10;
/** After this long, settle for a fix within ACCEPTABLE_ACCURACY_METERS (typical indoors). */
const SETTLE_AFTER_MS = 8000;
const ACCEPTABLE_ACCURACY_METERS = 30;
const ACCURATE_FIX_TIMEOUT_MS = 15000;

const accuracyOf = (fix: Location.LocationObject) => fix.coords.accuracy ?? Infinity;

async function ensureLocationServices() {
  if (await Location.hasServicesEnabledAsync()) return;

  if (Platform.OS === 'android') {
    try {
      // Shows the system dialog to turn on location / Google location accuracy.
      await Location.enableNetworkProviderAsync();
      if (await Location.hasServicesEnabledAsync()) return;
    } catch {
      // User declined the dialog.
    }
  }

  throw new Error('LOCATION_SERVICES_DISABLED');
}

/** Resolves with the most accurate GPS fix seen before the target accuracy or timeout is reached. */
function watchForAccurateFix(): Promise<Location.LocationObject | null> {
  return new Promise((resolve) => {
    let best: Location.LocationObject | null = null;
    let subscription: Location.LocationSubscription | null = null;
    let finished = false;

    const startedAt = Date.now();
    const isGoodEnough = (fix: Location.LocationObject) =>
      accuracyOf(fix) <= TARGET_ACCURACY_METERS ||
      (Date.now() - startedAt >= SETTLE_AFTER_MS &&
        accuracyOf(fix) <= ACCEPTABLE_ACCURACY_METERS);

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      clearTimeout(settleTimer);
      subscription?.remove();
      resolve(best);
    };

    const timer = setTimeout(finish, ACCURATE_FIX_TIMEOUT_MS);
    const settleTimer = setTimeout(() => {
      if (best && isGoodEnough(best)) finish();
    }, SETTLE_AFTER_MS);

    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1000,
        distanceInterval: 0,
        mayShowUserSettingsDialog: true,
      },
      (fix) => {
        if (!best || accuracyOf(fix) < accuracyOf(best)) best = fix;
        if (isGoodEnough(best)) finish();
      }
    )
      .then((sub) => {
        if (finished) sub.remove();
        else subscription = sub;
      })
      .catch(finish);
  });
}

async function getNativePosition(): Promise<{ latitude: number; longitude: number }> {
  await ensureLocationServices();

  const fix =
    (await watchForAccurateFix()) ??
    // No GPS fix in time (e.g. indoors) — fall back to the device's cached position.
    (await Location.getLastKnownPositionAsync());

  if (!fix) {
    throw new Error('LOCATION_UNAVAILABLE');
  }

  return {
    latitude: fix.coords.latitude,
    longitude: fix.coords.longitude,
  };
}

/** Read the device GPS position and resolve its address with Google. */
export async function fetchLiveLocation(): Promise<ResolvedLocation> {
  let position: { latitude: number; longitude: number };

  if (Platform.OS === 'web') {
    position = await getWebPosition();
  } else {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      throw new Error('PERMISSION_DENIED');
    }

    if (permission.android?.accuracy === 'coarse') {
      // Android 12+ shows the "Change to precise location" dialog on a repeat request.
      await Location.requestForegroundPermissionsAsync().catch(() => undefined);
    }

    position = await getNativePosition();
  }

  const { latitude, longitude } = position;
  const resolved = await reverseGeocodeGoogle(latitude, longitude);
  if (!resolved) {
    throw new Error('LOCATION_UNAVAILABLE');
  }
  return { ...resolved, coordinates: [longitude, latitude] };
}

export function getLocationErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === 'PERMISSION_DENIED') {
    return i18n.t('location.permissionDenied');
  }
  if (msg === 'LOCATION_SERVICES_DISABLED') {
    return i18n.t('location.servicesDisabled');
  }
  return i18n.t('location.fetchFailed');
}

export type LocationSuggestion = {
  id: string;
  label: string;
  city: string;
  state?: string;
  display: string;
  coordinates?: [number, number];
  /** Google suggestion that still needs its details resolved. */
  placeId?: string;
};

let placesSessionToken: string | null = null;

function getPlacesSessionToken() {
  placesSessionToken ??=
    Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  return placesSessionToken;
}

/** Search city/area suggestions for manual location entry (India-focused). */
export async function searchLocationSuggestions(
  query: string,
  near?: [number, number],
  nearCity?: string
): Promise<LocationSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  try {
    const { data } = await api.get<{ id: string; label: string; display: string }[]>(
      '/location/autocomplete',
      {
        params: {
          q: trimmed,
          sessionToken: getPlacesSessionToken(),
          ...(near ? { lng: near[0], lat: near[1] } : {}),
          ...(nearCity ? { city: nearCity } : {}),
        },
      }
    );
    return data.map(({ id, label, display }) => ({
      id,
      placeId: id,
      label,
      display,
      city: label,
    }));
  } catch {
    return [];
  }
}

/** Fill in city, state and coordinates for a suggestion before saving it. */
export async function resolveLocationSuggestion(
  suggestion: LocationSuggestion
): Promise<LocationSuggestion> {
  if (!suggestion.placeId) return suggestion;

  const sessionToken = placesSessionToken ?? undefined;
  placesSessionToken = null;
  const { data } = await api.get<Omit<LocationSuggestion, 'label'>>(
    `/location/places/${encodeURIComponent(suggestion.placeId)}`,
    { params: { sessionToken } }
  );

  return {
    id: suggestion.id,
    label: suggestion.label,
    display: (suggestion.display || data.display).replace(/,\s*India$/i, ''),
    city: data.city || suggestion.city,
    state: data.state || undefined,
    coordinates: data.coordinates,
  };
}
