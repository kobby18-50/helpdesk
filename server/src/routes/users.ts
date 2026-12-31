import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { prisma } from "../db";
import { requireAdmin, requireAuth } from "../lib/require-auth";

export const usersRouter = Router();

// User management is admin-only: applies to every route on this router.
usersRouter.use(requireAuth, requireAdmin);

usersRouter.get("/", async (_req, res) => {
  const users = await prisma.user.findMany({
    // Pick fields explicitly so sensitive columns or relations are never returned.
    select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  res.status(StatusCodes.OK).json({ users });
});
