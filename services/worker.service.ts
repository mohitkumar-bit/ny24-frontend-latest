import { api } from './api';
import { PAGE_SIZE, toPage, type Page } from '@/utils/pagination';

export const workerService = {
  async createProfile(data: any) {
    const response = await api.post('/worker/create-profile', data);
    return response.data;
  },

  async searchWorkers(params?: any, page = 1): Promise<Page<any>> {
    const { search, ...filters } = params || {};
    const query = typeof search === 'string' ? search.trim() : '';

    const response = await api.get('/worker/search', {
      params: {
        ...filters,
        ...(query ? { search: query } : {}),
        page,
        limit: PAGE_SIZE,
      },
      timeout: 30000,
    });
    return toPage(response.data, page, PAGE_SIZE);
  },

  async getMyProfile() {
    const response = await api.get('/worker/my-profile');
    return response.data;
  },

  async updateProfile(data: any) {
    const response = await api.put('/worker/update-profile', data);
    return response.data;
  },

  async getWorkerById(id: string) {
    const response = await api.get(`/worker/${id}`);
    return response.data;
  },
};
