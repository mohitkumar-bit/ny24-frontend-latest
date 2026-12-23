import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/services/api';
import { authService } from '@/services/auth.service';
import type { BillQuota } from '@/services/chat.service';

export const FREE_BILL_LIMIT = 20;
const STORAGE_KEY = 'gigseva_bills_generated_count';

async function getLocalUsed(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

async function setLocalUsed(used: number) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, String(Math.max(0, Math.floor(used))));
  } catch {
    /* ignore */
  }
}

function isActiveSubscription(user: any) {
  return user?.subscription?.status === 'active';
}

export function buildBillQuota(used: number, isSubscribed: boolean): BillQuota {
  if (isSubscribed) {
    return {
      isSubscribed: true,
      used: Math.max(0, used),
      limit: null,
      remaining: null,
      allowed: true,
    };
  }
  const safeUsed = Math.max(0, used);
  return {
    isSubscribed: false,
    used: safeUsed,
    limit: FREE_BILL_LIMIT,
    remaining: Math.max(0, FREE_BILL_LIMIT - safeUsed),
    allowed: safeUsed < FREE_BILL_LIMIT,
  };
}

/** Server quota when available; otherwise local free-plan counter. */
export async function resolveBillQuota(): Promise<BillQuota> {
  try {
    const response = await api.get('/chat/bill-quota');
    const remote = response.data as BillQuota;
    if (!remote.isSubscribed && typeof remote.used === 'number') {
      await setLocalUsed(remote.used);
    }
    return remote;
  } catch {
    let subscribed = false;
    try {
      const user = await authService.getProfile();
      subscribed = isActiveSubscription(user);
    } catch {
      /* ignore */
    }
    const used = await getLocalUsed();
    return buildBillQuota(used, subscribed);
  }
}

export async function resolveConsumeBillQuota(): Promise<BillQuota> {
  try {
    const response = await api.post('/chat/bill-consume');
    const remote = response.data as BillQuota;
    if (!remote.isSubscribed && typeof remote.used === 'number') {
      await setLocalUsed(remote.used);
    }
    return remote;
  } catch (error: any) {
    if (error?.response?.status === 403 && error?.response?.data?.code === 'BILL_LIMIT_REACHED') {
      const data = error.response.data;
      const quota = buildBillQuota(data.used ?? FREE_BILL_LIMIT, !!data.isSubscribed);
      await setLocalUsed(quota.used);
      throw error;
    }

    // API missing/offline — enforce free limit locally.
    let subscribed = false;
    try {
      const user = await authService.getProfile();
      subscribed = isActiveSubscription(user);
    } catch {
      /* ignore */
    }
    if (subscribed) return buildBillQuota(0, true);

    const used = await getLocalUsed();
    if (used >= FREE_BILL_LIMIT) {
      const quota = buildBillQuota(used, false);
      const err: any = new Error(
        `Free plan allows ${FREE_BILL_LIMIT} bills. Upgrade to keep generating bills.`
      );
      err.response = {
        status: 403,
        data: { code: 'BILL_LIMIT_REACHED', message: err.message, ...quota },
      };
      throw err;
    }

    const next = used + 1;
    await setLocalUsed(next);
    return buildBillQuota(next, false);
  }
}

export async function resolveRefundBillQuota(): Promise<BillQuota> {
  try {
    const response = await api.post('/chat/bill-refund');
    const remote = response.data as BillQuota;
    if (!remote.isSubscribed && typeof remote.used === 'number') {
      await setLocalUsed(remote.used);
    }
    return remote;
  } catch {
    let subscribed = false;
    try {
      const user = await authService.getProfile();
      subscribed = isActiveSubscription(user);
    } catch {
      /* ignore */
    }
    if (subscribed) return buildBillQuota(0, true);
    const used = await getLocalUsed();
    const next = Math.max(0, used - 1);
    await setLocalUsed(next);
    return buildBillQuota(next, false);
  }
}
