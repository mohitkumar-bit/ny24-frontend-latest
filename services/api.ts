import axios, { isAxiosError } from 'axios';
import { Platform } from 'react-native';
import { tokenStorage } from './tokenStorage';
import { forceLogout, shouldSkipTokenRefresh } from './authSession';
import i18n from '@/i18n';

// export const BASE_URL =  'https://api.gigseva.com/api';
export const BASE_URL =  'http://localhost:4000/api';


export function getPlayableVideoUrl(jobId: string) {
  return `${BASE_URL}/job/${jobId}/video-stream`;
}

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    // Required for free ngrok so browser/device doesn't get the HTML warning page
    'ngrok-skip-browser-warning': 'true',
  },
});

let refreshInFlight: Promise<string> | null = null;

export async function refreshAccessToken(): Promise<string> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const refreshToken = await tokenStorage.getRefreshToken();
    if (!refreshToken) {
      throw new Error('NO_REFRESH_TOKEN');
    }

    const res = await axios.post(
      `${BASE_URL}/auth/refresh`,
      { refreshToken },
      {
        headers: {
          'ngrok-skip-browser-warning': 'true',
        },
      }
    );
    const newAccessToken = res.data.accessToken as string;
    await tokenStorage.setTokens(newAccessToken, refreshToken);
    return newAccessToken;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

/** True when the refresh attempt proves the session is over, rather than a network or server hiccup. */
function isSessionExpiredError(error: unknown) {
  if (error instanceof Error && error.message === 'NO_REFRESH_TOKEN') return true;
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status === 400 || status === 401 || status === 403;
}

function cleanErrorMessage(raw: string) {
  const text = String(raw || '').trim();
  if (!text) return i18n.t('media.uploadFailed');

  // Express/multer HTML error pages — pull the real message out.
  const pre = text.match(/<pre>(?:Error:\s*)?([\s\S]*?)<\/pre>/i);
  if (pre?.[1]) {
    return pre[1].split('\n')[0].trim().slice(0, 180);
  }
  if (text.startsWith('<!DOCTYPE') || text.startsWith('<html')) {
    return i18n.t('media.uploadFailed');
  }
  return text.slice(0, 180);
}

async function parseFetchJson(response: Response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: cleanErrorMessage(text) };
  }
}

function localizeServerError(data: any) {
  if (data?.code === 'CONTENT_REJECTED') {
    data.message = i18n.t('media.contentRejected');
  }
  return data;
}

/** Native-safe multipart upload — fetch keeps Authorization + FormData reliable on Android. */
export async function postMultipart<T = unknown>(
  path: string,
  buildFormData: () => Promise<FormData> | FormData
): Promise<T> {
  const send = async (accessToken: string) => {
    const formData = await buildFormData();
    return fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      body: formData,
    });
  };

  let accessToken = await tokenStorage.getAccessToken();
  if (!accessToken) {
    await forceLogout();
    throw new Error('Not authenticated');
  }

  let response = await send(accessToken);

  if (response.status === 401) {
    try {
      accessToken = await refreshAccessToken();
      response = await send(accessToken);
    } catch (error) {
      if (!isSessionExpiredError(error)) throw error;
      await forceLogout();
      throw new Error('Session expired');
    }
  }

  const data = await parseFetchJson(response);

  if (!response.ok) {
    localizeServerError(data);
    const error: any = new Error(data?.message || i18n.t('media.uploadFailed'));
    error.response = { status: response.status, data };
    throw error;
  }

  return data as T;
}

api.interceptors.request.use(async (config) => {
  const token = await tokenStorage.getAccessToken();

  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Let the browser/RN set multipart boundary — default json Content-Type breaks uploads.
  if (config.data instanceof FormData && config.headers) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url ?? '';
    const errorCode = error.response?.data?.code;
    localizeServerError(error.response?.data);

    if (!originalRequest) {
      return Promise.reject(error);
    }

    // 403 is used for business rules (chat limits, permissions) — not session expiry.
    if (status !== 401) {
      return Promise.reject(error);
    }

    // Login/register wrong credentials etc. — do not logout
    if (shouldSkipTokenRefresh(requestUrl)) {
      return Promise.reject(error);
    }

    if (errorCode === 'SESSION_REVOKED') {
      await forceLogout('session_replaced');
      return Promise.reject(error);
    }

    // Already tried refresh — session is dead (expired), not necessarily replaced
    if (originalRequest._retry) {
      await forceLogout();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    let newAccessToken: string;
    try {
      newAccessToken = await refreshAccessToken();
    } catch (refreshError) {
      if (isSessionExpiredError(refreshError)) {
        const revoked =
          isAxiosError(refreshError) && refreshError.response?.data?.code === 'SESSION_REVOKED';
        await forceLogout(revoked ? 'session_replaced' : undefined);
        return Promise.reject(error);
      }
      return Promise.reject(refreshError);
    }

    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

    // RN FormData is consumed on the first request; rebuild before retrying uploads.
    const uploadMeta = originalRequest._nativeUploadMeta;
    if (uploadMeta) {
      const formData = new FormData();
      formData.append('media', {
        uri: uploadMeta.uri,
        type: uploadMeta.mimeType,
        name: uploadMeta.filename,
      } as any);
      originalRequest.data = formData;
    }

    return api(originalRequest);
  }
);
