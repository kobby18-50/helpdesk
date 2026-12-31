import { Roles, type CreateUserInput } from "core";
import { prisma } from "../db";
import { createUserWithPassword } from "../lib/users";
import { publicUserFields, type PublicUser } from "../types/user";

/** All users, active and inactive, ordered by name. */
export function getAllUsers(): Promise<PublicUser[]> {
  return prisma.user.findMany({
    select: publicUserFields,
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

/** Creates an active agent. Throws DuplicateEmailError if the email is taken. */
export async function createAgent(input: CreateUserInput): Promise<PublicUser> {
  const { id } = await createUserWithPassword({ ...input, role: Roles.AGENT });
  return prisma.user.findUniqueOrThrow({ where: { id }, select: publicUserFields });
}
