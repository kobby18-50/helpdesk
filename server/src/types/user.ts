import type { Prisma } from "../generated/prisma/client";

/** The only user columns the API returns, so sensitive ones can't leak. */
export const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

/** A user as returned by the API. Derived from publicUserFields, so they can't drift apart. */
export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserFields }>;
