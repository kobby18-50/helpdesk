import { act, screen, waitFor, waitForElementToBeRemoved, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios from "axios";
import { beforeEach, describe, expect, test, vi, type MockInstance } from "vitest";
import { Roles } from "core";
import type { User } from "@/types/user";
import { renderWithQuery } from "@/test/render";
import { UsersPage } from "./UsersPage";

const admin: User = {
  id: "1",
  name: "Ada Admin",
  email: "ada@example.com",
  role: Roles.ADMIN,
  isActive: true,
  createdAt: "2026-03-15T12:00:00.000Z",
};
const inactiveAgent: User = {
  id: "2",
  name: "Ian Inactive",
  email: "ian@example.com",
  role: Roles.AGENT,
  isActive: false,
  createdAt: "2026-04-20T12:00:00.000Z",
};
const usersResponse = { data: { users: [admin, inactiveAgent] } };

let get: MockInstance<typeof axios.get>;

beforeEach(() => {
  // Mock the network only, so the real user service is tested too.
  get = vi.spyOn(axios, "get");
});

/** A promise the test resolves itself, to hold a request open. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function cellsOf(user: User) {
  const row = screen.getByRole("row", { name: new RegExp(user.email) });
  return within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
}

describe("UsersPage", () => {
  test("shows a loading skeleton until the users arrive", async () => {
    const response = deferred<typeof usersResponse>();
    get.mockReturnValue(response.promise);
    renderWithQuery(<UsersPage />);

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading users" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    response.resolve(usersResponse);

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("lists each user with their role, status and created date", async () => {
    get.mockResolvedValue(usersResponse);
    renderWithQuery(<UsersPage />);
    await screen.findByRole("table");

    expect(get).toHaveBeenCalledExactlyOnceWith("/api/users");
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Name",
      "Email",
      "Role",
      "Status",
      "Created",
    ]);
    expect(screen.getAllByRole("row")).toHaveLength(3); // header + 2 users
    // The date's format depends on the machine's locale, so match only its parts.
    expect(cellsOf(admin)).toEqual([
      "Ada Admin",
      "ada@example.com",
      "Admin",
      "Active",
      expect.stringMatching(/15.*2026|2026.*15/),
    ]);
    expect(cellsOf(inactiveAgent)).toEqual([
      "Ian Inactive",
      "ian@example.com",
      "Agent",
      "Inactive",
      expect.stringMatching(/20.*2026|2026.*20/),
    ]);
  });

  test("shows an error, and loads the users when retried", async () => {
    get.mockRejectedValueOnce(new Error("Request failed with status code 500"));
    renderWithQuery(<UsersPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load users. Please try again.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    const retry = deferred<typeof usersResponse>();
    get.mockReturnValueOnce(retry.promise);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    // Nothing has loaded yet, so the page goes back to the skeleton.
    expect(screen.getByRole("status", { name: "Loading users" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    retry.resolve(usersResponse);

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  test("keeps showing the loaded users when a later refresh fails", async () => {
    get.mockResolvedValueOnce(usersResponse);
    const { queryClient } = renderWithQuery(<UsersPage />);
    await screen.findByRole("table");

    get.mockRejectedValueOnce(new Error("Network Error"));
    await act(() => queryClient.refetchQueries({ queryKey: ["users"] }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(cellsOf(admin)).toContain("ada@example.com");

    const retry = deferred<typeof usersResponse>();
    get.mockReturnValueOnce(retry.promise);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    // The busy button's name also includes its spinner's "Loading" label.
    expect(screen.getByRole("button", { name: /Try again/ })).toBeDisabled();
    expect(cellsOf(admin)).toContain("ada@example.com");

    retry.resolve(usersResponse);
    await waitForElementToBeRemoved(() => screen.queryByRole("alert"));
    expect(cellsOf(admin)).toContain("ada@example.com");
  });
});

describe("New user dialog", () => {
  const newUserDialog = () => screen.queryByRole("dialog", { name: "New user" });

  async function openDialog() {
    const user = userEvent.setup();
    get.mockResolvedValue(usersResponse);
    renderWithQuery(<UsersPage />);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New user" }));
    expect(await screen.findByRole("dialog", { name: "New user" })).toBeInTheDocument();
    return user;
  }

  test("is hidden at first, and shown when the New user button is clicked", async () => {
    const user = userEvent.setup();
    get.mockResolvedValue(usersResponse);
    renderWithQuery(<UsersPage />);
    await screen.findByRole("table");
    expect(newUserDialog()).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New user" }));

    expect(await screen.findByRole("dialog", { name: "New user" })).toBeInTheDocument();
  });

  test("is hidden when Escape is pressed", async () => {
    const user = await openDialog();

    await user.keyboard("{Escape}");

    await waitFor(() => expect(newUserDialog()).not.toBeInTheDocument());
  });

  test("stays open when clicked inside, and is hidden when clicked outside", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("heading", { name: "New user" }));
    expect(newUserDialog()).toBeInTheDocument();

    await user.click(document.body);
    await waitFor(() => expect(newUserDialog()).not.toBeInTheDocument());
  });
});
