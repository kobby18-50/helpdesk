import { z } from "zod";
import { Roles } from "../roles";

export const MIN_NAME_LENGTH = 3;
export const MAX_NAME_LENGTH = 100;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(MAX_PASSWORD_LENGTH, `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`);

/** Body of POST /api/users and the "New user" form. No role: new users are always agents. */
export const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(MIN_NAME_LENGTH, `Name must be at least ${MIN_NAME_LENGTH} characters.`)
    .max(MAX_NAME_LENGTH, `Name must be at most ${MAX_NAME_LENGTH} characters.`),
  // Better Auth lowercases emails on sign-in, so store them lowercased.
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: passwordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

/** Server only: also sets the role. Never validate a request body with this one. */
export const newUserSchema = createUserSchema.extend({
  role: z.enum(Roles).default(Roles.AGENT),
});

export type NewUser = z.input<typeof newUserSchema>;
