"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@/lib/hooks/use-auth";

/**
 * Restores a session from the saved refresh token once, on first mount.
 * Renders children immediately — the route guard handles the loading state.
 */
function AuthBootstrap({ children }: { children: React.ReactNode }) {
  const { bootstrap } = useAuth();

  useEffect(() => {
    void bootstrap();
    // bootstrap is stable (useCallback); run exactly once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap>{children}</AuthBootstrap>
    </QueryClientProvider>
  );
}
