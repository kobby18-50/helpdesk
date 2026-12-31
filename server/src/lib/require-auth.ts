import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { ReasonPhrases } from "http-status-codes";
import { Roles } from "core";
import { UnauthenticatedError, UnauthorizedError } from "../errors";
import { auth, type AuthSession } from "./auth";

declare global {
  namespace Express {
    interface Locals {
      /** Set by requireAuth: the signed-in user's session (read fresh from the database). */
      auth: AuthSession;
    }
  }
}

/**
 * Rejects requests without a valid session (401) or from a deactivated user (403).
 * On success the session is available as `res.locals.auth`.
 */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) throw new UnauthenticatedError(ReasonPhrases.UNAUTHORIZED);
  if (!session.user.isActive) throw new UnauthorizedError(ReasonPhrases.FORBIDDEN);
  res.locals.auth = session;
  next();
};

/** Use after requireAuth: allows only admins (403 otherwise). */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.auth.user.role !== Roles.ADMIN) {
    throw new UnauthorizedError(ReasonPhrases.FORBIDDEN);
  }
  next();
};
