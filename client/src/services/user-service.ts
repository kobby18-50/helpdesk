import axios from "axios";

/** A user as returned by GET /api/users (server/src/routes/users.ts). */
export type User = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "AGENT";
  isActive: boolean;
  createdAt: string;
};

/** Rejects with an AxiosError on a non-2xx response. */
export async function fetchUsers(): Promise<User[]> {
  const { data } = await axios.get<{ users: User[] }>("/api/users");
  return data.users;
}
