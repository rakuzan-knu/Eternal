import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from './api';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

type Params = Record<string, string | number | boolean | undefined>;

/** Cursor-paginated admin list: `{ items, nextCursor }` responses joined into one array. */
export function useCursorList<T>(key: readonly unknown[], path: string, params: Params = {}) {
  const query = useInfiniteQuery({
    queryKey: [...key, params],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.get<Page<T>>(path, { ...params, cursor: pageParam, limit: 25 }, signal),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return {
    ...query,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
  };
}
