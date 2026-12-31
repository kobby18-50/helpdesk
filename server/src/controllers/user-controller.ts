import { createUserSchema } from "core";
import type { RequestHandler } from "express";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import { BadRequestError } from "../errors";
import * as userService from "../services/user-service";

export const getAllUsers: RequestHandler = async (req, res) => {
  const users = await userService.getAllUsers();
  res.status(StatusCodes.OK).json({ users });
};

export const createUser: RequestHandler = async (req, res) => {
  const body = createUserSchema.safeParse(req.body);
  if (!body.success) {
    throw new BadRequestError(body.error.issues[0]?.message ?? ReasonPhrases.BAD_REQUEST);
  }

  const user = await userService.createAgent(body.data);
  res.status(StatusCodes.CREATED).json({ user });
};
