-- Renaming keeps every user's role, and the column default follows the renamed value.
ALTER TYPE "Role" RENAME VALUE 'ADMIN' TO 'admin';
ALTER TYPE "Role" RENAME VALUE 'AGENT' TO 'agent';
