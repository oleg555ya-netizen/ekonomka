/** Compile-time auth switch. Kept out of `client.ts` so the home screen does not load Better Auth when sign-in is off. */
export const authEnabled = import.meta.env.VITE_AUTH_ENABLED !== "false";
