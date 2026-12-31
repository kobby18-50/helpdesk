import type { Roles } from "core";

/** A user as returned by the API (PublicUser in server/src/types/user.ts). */
export type User = {
  id: string;
  name: string;
  email: string;
  role: Roles;
  isActive: boolean;
  createdAt: string;
};
