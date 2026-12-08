import { authClient } from "./client";
import type { CurrentUserState } from "./use-current-user";

/** Poll the session outside React so the Better Auth client stays off the first paint when auth is disabled. */
export function watchSession(listener: (state: CurrentUserState) => void) {
  let stop = false;
  const pull = () => {
    void authClient
      .getSession()
      .then((result) => {
        if (stop) return;
        const user = result.data?.user;
        listener({
          user: user
            ? {
                id: user.id,
                displayName: user.name ?? null,
                primaryEmail: user.email ?? null,
                profileImageUrl: user.image ?? null,
                isDevFallback: false,
              }
            : null,
          isPending: false,
        });
      })
      .catch(() => {
        if (!stop) listener({ user: null, isPending: false });
      });
  };
  pull();
  const timer = setInterval(pull, 60_000);
  return () => {
    stop = true;
    clearInterval(timer);
  };
}
