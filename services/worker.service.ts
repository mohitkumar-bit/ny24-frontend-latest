import { api } from './api';
import { categoryService } from './category.service';

const mergeById = <T extends { _id: string }>(lists: T[][]): T[] => {
  const byId = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      if (item?._id) byId.set(item._id, item);
    }
  }
  return Array.from(byId.values());
};

const workerMatchesQuery = (
  worker: any,
  q: string,
  matchedCategoryIds: Set<string>
): boolean => {
  const skills = Array.isArray(worker?.skills) ? worker.skills : [];
  const skillIds = skills.map((s: any) => String(s?._id || s));
  if (matchedCategoryIds.size > 0 && skillIds.some((id: string) => matchedCategoryIds.has(id))) {
    return true;
  }

  const loc = worker?.location || {};
  const skillNames = skills.map((s: any) => s?.name || '').join(' ');
  const haystack = [
    worker?.title,
    worker?.description,
    worker?.user?.name,
    skillNames,
    loc.city,
    loc.state,
    loc.country,
    loc.district,
    loc.address,
    loc.pincode,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(q);
};

export const workerService = {
  async createProfile(data: any) {
    const response = await api.post('/worker/create-profile', data);
    return response.data;
  },

  async searchWorkers(params?: any) {
    const { search, ...filters } = params || {};
    const query = typeof search === 'string' ? search.trim() : '';

    const response = await api.get('/worker/search', {
      params: query ? { ...filters, search: query } : filters,
      timeout: 30000,
    });
    return response.data;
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
