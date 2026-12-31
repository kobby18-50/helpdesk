import axios from "axios";
import type { CreateUserInput } from "core";
import type { User } from "@/types/user";

/** Rejects with an AxiosError on a non-2xx response. */
export async function fetchUsers(): Promise<User[]> {
  const { data } = await axios.get<{ users: User[] }>("/api/users");
  return data.users;
}

/** Rejects with an AxiosError on a non-2xx response (409 if the email is taken). */
export async function createUser(newUser: CreateUserInput): Promise<User> {
  const { data } = await axios.post<{ user: User }>("/api/users", newUser);
  return data.user;
}
