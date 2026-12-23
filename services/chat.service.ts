import i18n from '@/i18n';
import { api, postMultipart } from './api';
import { buildChatMediaFormData } from './formDataUpload';

export type SendMessageParams = {
  receiverId?: string;
  conversationId?: string;
  text?: string;
  mediaUrl?: string;
  messageType?: 'text' | 'image' | 'audio' | 'location' | 'file';
  mediaDuration?: number;
  replyToId?: string;
  location?: { lat: number; lng: number; address?: string };
};

export const googleMapsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

export const sendMessage = async (params: SendMessageParams) => {
  const response = await api.post('/chat/send', params);
  return response.data;
};

export const uploadChatMedia = async (
  uri: string,
  mimeType: string,
  filename: string
) => {
  // Use fetch multipart on all platforms — axios + FormData is flaky on web.
  return postMultipart<{ mediaUrl: string; messageType: 'image' | 'audio' | 'file' }>(
    '/chat/upload-media',
    () => buildChatMediaFormData(uri, mimeType, filename)
  );
};

export const claimChatSlot = async (params: { conversationId?: string; receiverId?: string }) => {
  const response = await api.post('/chat/claim-slot', params);
  return response.data;
};

export const checkChatLimit = async (receiverId: string) => {
  try {
    const response = await api.get(`/chat/check-limit/${receiverId}`);
    return response.data;
  } catch (error: any) {
    throw error.response?.data || error.message || i18n.t('chat.checkLimitFailed');
  }
};

export const getConversations = async () => {
  const response = await api.get('/chat/conversations');
  return response.data;
};

export const getMessages = async (conversationId: string) => {
  const response = await api.get(`/chat/messages/${conversationId}`);
  const data = response.data;
  if (Array.isArray(data)) return data;
  if (data?.messages && Array.isArray(data.messages)) return data.messages;
  return [];
};

export const togglePinConversation = async (conversationId: string) => {
  const response = await api.patch(`/chat/pin/${conversationId}`);
  return response.data;
};

export const getBlockStatus = async (userId: string) => {
  const response = await api.get(`/chat/block-status/${userId}`);
  return response.data as {
    isBlocked: boolean;
    blockedByMe: boolean;
    message?: string;
  };
};

export const blockUser = async (userId: string) => {
  const response = await api.post(`/chat/block/${userId}`);
  return response.data;
};

export const unblockUser = async (userId: string) => {
  const response = await api.delete(`/chat/block/${userId}`);
  return response.data;
};

export const reportUser = async (data: {
  reportedUserId: string;
  conversationId?: string;
  reason: string;
  details?: string;
}) => {
  const response = await api.post('/chat/report', data);
  return response.data;
};

export type BillQuota = {
  isSubscribed: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  allowed: boolean;
};

export const getBillQuota = async () => {
  const { resolveBillQuota } = await import('@/utils/billQuota');
  return resolveBillQuota();
};

export const consumeBillQuota = async () => {
  const { resolveConsumeBillQuota } = await import('@/utils/billQuota');
  return resolveConsumeBillQuota();
};

export const refundBillQuota = async () => {
  const { resolveRefundBillQuota } = await import('@/utils/billQuota');
  return resolveRefundBillQuota();
};
