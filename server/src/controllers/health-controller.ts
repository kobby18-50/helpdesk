import type { RequestHandler } from "express";
import { StatusCodes } from "http-status-codes";

export const getHealth: RequestHandler = (req, res) => {
  res.status(StatusCodes.OK).json({ status: "ok", timestamp: new Date().toISOString() });
};
