import { Router } from "express";
import { createUser, getAllUsers } from "../controllers/user-controller";
import { requireAdmin, requireAuth } from "../lib/require-auth";

export const usersRouter = Router();

// User management is admin-only: applies to every route on this router.
usersRouter.use(requireAuth, requireAdmin);

usersRouter.get("/", getAllUsers);
usersRouter.post("/", createUser);
