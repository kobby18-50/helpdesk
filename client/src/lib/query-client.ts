import { QueryClient } from "@tanstack/react-query";

/** Shared TanStack Query cache. Cleared on sign-out (see Layout). */
export const queryClient = new QueryClient({
  defaultOptions: {
    // One retry, so a real failure reaches the user quickly.
    queries: { retry: 1 },
  },
});
