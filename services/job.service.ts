import { Platform } from 'react-native';
import { api, postMultipart } from './api';
import { appendImageToFormData } from './formDataUpload';
import { PAGE_SIZE, toPage, type Page } from '@/utils/pagination';

export interface JobPost {
  _id: string;
  title: string;
  description: string;
  categories: any[];
  price: number;
  location: {
    address: string;
    city: string;
    state: string;
  };
  author: any;
  status: string;
  createdAt: string;
  publishedAt?: string | null;
  expiresAt?: string | null;
  isArchived?: boolean;
  isFeatured?: boolean;
  featuredAt?: string | null;
  featuredEndsAt?: string | null;
  isVideoPost?: boolean;
  isVideoActive?: boolean;
  videoUrl?: string | null;
  videoExpiresAt?: string | null;
  isBannerAd?: boolean;
  isBannerActive?: boolean;
  bannerUrl?: string | null;
  bannerExpiresAt?: string | null;
  requirements?: {
    gender?: 'Any' | 'Male' | 'Female';
    minAge?: number | null;
    maxAge?: number | null;
  };
  images?: string[];
}

export const jobService = {
  async uploadImage(uri: string) {
    const buildFormData = async () => {
      const formData = new FormData();
      await appendImageToFormData(formData, 'image', uri, 'job-photo.jpg');
      return formData;
    };

    // Native: use fetch multipart (same as chat/profile) — axios FormData often fails on Android.
    if (Platform.OS === 'web') {
      const formData = await buildFormData();
      const response = await api.post('/job/upload-image', formData, {
        timeout: 120000,
      });
      return response.data.imageUrl as string;
    }

    const data = await postMultipart<{ imageUrl: string }>('/job/upload-image', buildFormData);
    return data.imageUrl;
  },

  async uploadVideo(uri: string, mimeType = 'video/mp4', durationSeconds?: number | null) {
    const buildFormData = async () => {
      const formData = new FormData();
      const { appendVideoToFormData } = await import('./formDataUpload');
      await appendVideoToFormData(
        formData,
        'video',
        uri,
        'promo-video.mp4',
        mimeType,
        durationSeconds
      );
      return formData;
    };

    if (Platform.OS === 'web') {
      const formData = await buildFormData();
      const response = await api.post('/job/upload-video', formData, {
        timeout: 300000,
      });
      return response.data.videoUrl as string;
    }

    const data = await postMultipart<{ videoUrl: string }>(
      '/job/upload-video',
      buildFormData
    );
    return data.videoUrl;
  },

  async createVideoPost(data: any) {
    const response = await api.post('/job/video', data);
    return response.data;
  },

  async createBannerAd(data: any) {
    const response = await api.post('/job/banner', data);
    return response.data;
  },

  async createJob(data: any) {
    const response = await api.post('/job', data);
    return response.data;
  },

  async getJobsPage(
    params: Record<string, any> = {},
    page = 1,
    limit = PAGE_SIZE
  ): Promise<Page<JobPost>> {
    const response = await api.get('/job', { params: { ...params, page, limit }, timeout: 30000 });
    return toPage<JobPost>(response.data, page, limit);
  },

  async getJobById(id: string): Promise<JobPost> {
    const response = await api.get(`/job/${id}`);
    return response.data;
  },

  async getMyJobs(): Promise<JobPost[]> {
    const response = await api.get('/job/me');
    return response.data;
  },

  async updateJob(id: string, data: any) {
    const response = await api.put(`/job/${id}`, data);
    return response.data;
  },

  async deleteJob(id: string) {
    const response = await api.delete(`/job/${id}`);
    return response.data;
  },

  async getQuota() {
    const response = await api.get('/job/quota');
    return response.data as {
      plan: 'free' | 'pro' | 'business';
      postCount: number;
      featuredCount: number;
      postLimit: number;
      featuredLimit: number;
      extraPostCredits: number;
      extraFeatureCredits: number;
      videoPostCredits: number;
      bannerAdCredits: number;
      subscriptionPostsUsed: number;
      subscriptionPostsRemaining: number;
      subscriptionFeaturesUsed: number;
      subscriptionFeaturesRemaining: number;
      extraPostPrice: number;
      extraFeaturePrice: number;
      videoPostPrice: number;
      bannerAdPrice: number;
      canPostFree: boolean;
      canFeatureFree: boolean;
      canPublishVideoPost: boolean;
      canPublishBannerAd: boolean;
    };
  },

  async createAddonOrder(data: any) {
    const response = await api.post('/job/addon-order', data);
    return response.data as {
      paid: boolean;
      job?: JobPost;
      merchantOrderId?: string;
      checkoutUrl?: string;
      amount?: number;
      kind?: string;
      message?: string;
    };
  },

  async createFeatureOrder(jobId: string) {
    const response = await api.post(`/job/${jobId}/feature-order`);
    return response.data as {
      paid: boolean;
      job?: JobPost;
      merchantOrderId?: string;
      checkoutUrl?: string;
      amount?: number;
      kind?: string;
      message?: string;
    };
  },

  async repostJob(jobId: string) {
    const response = await api.post(`/job/${jobId}/repost`);
    return response.data as { success: boolean; job: JobPost; message?: string };
  },
};
