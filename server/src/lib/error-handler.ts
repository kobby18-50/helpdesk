import type { ErrorRequestHandler } from "express";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import { CustomApi } from "../errors";

/** Turns errors into JSON responses. Mount it last, after every route. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof CustomApi) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error(err);
  res
    .status(StatusCodes.INTERNAL_SERVER_ERROR)
    .json({ error: ReasonPhrases.INTERNAL_SERVER_ERROR });
};
