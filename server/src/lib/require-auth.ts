import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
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
  if (!session) {
    res.status(StatusCodes.UNAUTHORIZED).json({ error: ReasonPhrases.UNAUTHORIZED });
    return;
  }
  if (!session.user.isActive) {
    res.status(StatusCodes.FORBIDDEN).json({ error: ReasonPhrases.FORBIDDEN });
    return;
  }
  res.locals.auth = session;
  next();
};

/** Use after requireAuth: allows only admins (403 otherwise). */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.auth.user.role !== "ADMIN") {
    res.status(StatusCodes.FORBIDDEN).json({ error: ReasonPhrases.FORBIDDEN });
    return;
  }
  next();
};
