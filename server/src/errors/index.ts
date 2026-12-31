import { Prisma } from "../generated/prisma/client";

export { BadRequestError } from "./bad-request";
export { default as CustomApi } from "./custom-api";
export { DuplicateEmailError } from "./duplicate-email";
export { UnauthenticatedError } from "./unauthenticated";
export { UnauthorizedError } from "./unauthorized";

/** True if a database write failed because a unique value is already in use. */
export function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}
