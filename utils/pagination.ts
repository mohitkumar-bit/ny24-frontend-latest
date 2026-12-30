export const PAGE_SIZE = 10;

export interface Page<T> {
  items: T[];
  total: number;
  hasMore: boolean;
}

export function toPage<T>(data: any, page: number, limit: number): Page<T> {
  // Older servers ignore `page` and return the whole list.
  if (Array.isArray(data)) {
    const start = (page - 1) * limit;
    return {
      items: data.slice(start, start + limit),
      total: data.length,
      hasMore: start + limit < data.length,
    };
  }

  const items: T[] = Array.isArray(data?.items) ? data.items : [];
  return {
    items,
    total: Number(data?.total) || items.length,
    hasMore: data?.hasMore === true,
  };
}
