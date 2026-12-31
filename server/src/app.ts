import express, { type ErrorRequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import { auth } from "./lib/auth";
import { healthRouter } from "./routes/health";
import { usersRouter } from "./routes/users";

export function createApp() {
  const app = express();

  // Better Auth must be mounted before express.json(), which would consume the body.
  app.all("/api/auth/*splat", toNodeHandler(auth));

  app.use(express.json());

  app.use("/api/health", healthRouter);
  app.use("/api/users", usersRouter);

  // Unknown API routes
  app.use("/api", (_req, res) => {
    res.status(StatusCodes.NOT_FOUND).json({ error: ReasonPhrases.NOT_FOUND });
  });

  // Express 5 forwards rejected promises from async handlers here automatically.
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: ReasonPhrases.INTERNAL_SERVER_ERROR });
  };
  app.use(errorHandler);

  return app;
}
