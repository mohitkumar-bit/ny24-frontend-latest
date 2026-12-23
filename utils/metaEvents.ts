import { NativeModules, Platform } from 'react-native';

import {
  META_APP_ID,
  META_CLIENT_TOKEN,
  META_DISPLAY_NAME,
} from '@/constants/meta';

/**
 * Meta (Facebook) App Events.
 *
 * Only coarse, non-personal values are sent: event names, content types, category
 * names, counts and success flags. Never pass names, phone numbers, emails, user/post
 * ids, chat text or raw search text to these helpers.
 *
 * No-op on web, in Expo Go, and on builds made before react-native-fbsdk-next was added.
 */

type FbsdkModule = typeof import('react-native-fbsdk-next');
type EventParams = Record<string, string | number>;

export type JobSearchSource = 'text' | 'filter' | 'category';

const CUSTOM_EVENTS = {
  jobPosted: 'JobPosted',
} as const;

let sdk: FbsdkModule | null | undefined;
let initPromise: Promise<boolean> | null = null;

function getSdk(): FbsdkModule | null {
  if (sdk !== undefined) return sdk;
  sdk = null;
  if (Platform.OS === 'web' || !NativeModules.FBAppEventsLogger) return sdk;
  try {
    // Loaded lazily: the package touches native modules at import time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sdk = require('react-native-fbsdk-next') as FbsdkModule;
  } catch {
    sdk = null;
  }
  return sdk;
}

function flushEvents(fb: FbsdkModule) {
  try {
    fb.AppEventsLogger.flush();
  } catch {
    // ignore
  }
}

/**
 * Full Meta SDK bootstrap for Android + iOS.
 * Native plugin config (app.json) must also have AutoInit / AutoLog / AdvertiserID enabled
 * and a fresh native rebuild so App ID + Client Token land in the manifest / Info.plist.
 */
export async function initMetaEventsAsync(): Promise<boolean> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const fb = getSdk();
    if (!fb) {
      if (__DEV__) {
        console.warn(
          '[Meta] SDK native module missing — rebuild a dev/preview client with react-native-fbsdk-next (Expo Go will not work).'
        );
      }
      return false;
    }

    try {
      // Belt-and-suspenders: native meta-data should already set these via the config plugin.
      fb.Settings.setAppID(META_APP_ID);
      fb.Settings.setClientToken(META_CLIENT_TOKEN);
      fb.Settings.setAppName(META_DISPLAY_NAME);
      fb.Settings.setAutoLogAppEventsEnabled(true);
      fb.Settings.setAdvertiserIDCollectionEnabled(true);

      if (Platform.OS === 'ios') {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const tracking = require('expo-tracking-transparency') as typeof import('expo-tracking-transparency');
          const { status } = await tracking.requestTrackingPermissionsAsync();
          fb.Settings.initializeSDK();
          if (status === 'granted') {
            await fb.Settings.setAdvertiserTrackingEnabled(true);
          }
        } catch (error) {
          if (__DEV__) console.warn('[Meta] ATT request failed', error);
          fb.Settings.initializeSDK();
        }
      } else {
        fb.Settings.initializeSDK();
      }

      // Force ActivateApp / queued auto events to Meta quickly (needed for Test Events).
      flushEvents(fb);

      if (__DEV__) {
        console.log('[Meta] SDK initialized', {
          appID: META_APP_ID,
          platform: Platform.OS,
          packageHint: 'com.tripledots.geegseva',
        });
      }
      return true;
    } catch (error) {
      if (__DEV__) console.warn('[Meta] SDK init failed', error);
      return false;
    }
  })();

  return initPromise;
}

/** Fire-and-forget wrapper used from root layout. */
export function initMetaEvents(): void {
  void initMetaEventsAsync();
}

function standardEvent(name: keyof FbsdkModule['AppEventsLogger']['AppEvents'], fallback: string) {
  return getSdk()?.AppEventsLogger.AppEvents?.[name] || fallback;
}

function standardParam(name: keyof FbsdkModule['AppEventsLogger']['AppEventParams'], fallback: string) {
  return getSdk()?.AppEventsLogger.AppEventParams?.[name] || fallback;
}

function logEvent(eventName: string, params?: EventParams) {
  const fb = getSdk();
  if (!fb) return;
  try {
    if (params) fb.AppEventsLogger.logEvent(eventName, params);
    else fb.AppEventsLogger.logEvent(eventName);
    flushEvents(fb);
  } catch {
    // Analytics must never break the app
  }
}

const recentKeys = new Map<string, number>();

/** Drops repeats of the same action fired again within `windowMs` (double taps, re-renders). */
function isRepeat(key: string, windowMs: number) {
  const now = Date.now();
  const last = recentKeys.get(key);
  recentKeys.set(key, now);
  return last !== undefined && now - last < windowMs;
}

function categoryParam(name?: string | null): EventParams {
  const value = typeof name === 'string' ? name.trim().slice(0, 40) : '';
  return value ? { category: value } : {};
}

/** Account created and phone verified (sign-up OTP accepted). */
export function logCompletedRegistration() {
  if (isRepeat('registration', 60_000)) return;
  logEvent(standardEvent('CompletedRegistration', 'fb_mobile_complete_registration'), {
    [standardParam('RegistrationMethod', 'fb_registration_method')]: 'phone_otp',
  });
}

/** A job/service post was published. */
export function logJobPosted(input: { categoryNames: string[]; hasImages: boolean }) {
  if (isRepeat('job_posted', 5_000)) return;
  logEvent(CUSTOM_EVENTS.jobPosted, {
    [standardParam('ContentType', 'fb_content_type')]: 'job_post',
    [standardParam('NumItems', 'fb_num_items')]: input.categoryNames.length,
    has_images: input.hasImages ? 1 : 0,
    ...categoryParam(input.categoryNames[0]),
  });
}

/**
 * Search results loaded. `dedupeKey` should identify the search locally (it is not sent);
 * the search text itself is never sent to Meta.
 */
export function logJobSearch(input: {
  source: JobSearchSource;
  dedupeKey: string;
  resultCount: number;
  hasQuery: boolean;
}) {
  if (isRepeat(`search:${input.source}:${input.dedupeKey}`, 10_000)) return;
  logEvent(standardEvent('Searched', 'fb_mobile_search'), {
    [standardParam('ContentType', 'fb_content_type')]: 'job_post',
    [standardParam('Success', 'fb_success')]: input.resultCount > 0 ? 1 : 0,
    search_source: input.source,
    has_query: input.hasQuery ? 1 : 0,
  });
}

/** Someone else's worker profile finished loading. */
export function logWorkerProfileViewed(input: { categoryName?: string | null }) {
  logEvent(standardEvent('ViewedContent', 'fb_mobile_content_view'), {
    [standardParam('ContentType', 'fb_content_type')]: 'worker_profile',
    ...categoryParam(input.categoryName),
  });
}

/** Job application accepted by the server. */
export function logJobApplication(input: { categoryName?: string | null }) {
  if (isRepeat('job_application', 5_000)) return;
  logEvent(standardEvent('SubmitApplication', 'SubmitApplication'), {
    [standardParam('ContentType', 'fb_content_type')]: 'job_post',
    ...categoryParam(input.categoryName),
  });
}

/** First message successfully sent in a conversation that had no messages yet. */
export function logChatStarted() {
  logEvent(standardEvent('Contact', 'Contact'), {
    [standardParam('ContentType', 'fb_content_type')]: 'chat',
  });
}
