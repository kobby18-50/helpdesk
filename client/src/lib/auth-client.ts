import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";

// Calls /api/auth/* on the current origin (Vite proxies /api to the server in dev).
export const authClient = createAuthClient({
  plugins: [
    // Mirror the server's additional user fields (client and server are separate projects).
    inferAdditionalFields({
      user: {
        role: { type: "string", input: false },
        isActive: { type: "boolean", input: false },
      },
    }),
  ],
});

export const { useSession, signIn, signOut } = authClient;
