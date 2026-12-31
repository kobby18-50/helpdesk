import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios, { AxiosError, type AxiosResponse } from "axios";
import { StatusCodes } from "http-status-codes";
import { beforeEach, describe, expect, test, vi, type MockInstance } from "vitest";
import { Roles } from "core";
import { UsersPage } from "@/pages/UsersPage";
import type { User } from "@/types/user";
import { renderWithQuery } from "@/test/render";

const input = { name: "Nia New", email: "nia@example.com", password: "password1234" };
const created: User = {
  id: "9",
  name: input.name,
  email: input.email,
  role: Roles.AGENT,
  isActive: true,
  createdAt: "2026-05-10T12:00:00.000Z",
};

let get: MockInstance<typeof axios.get>;
let post: MockInstance<typeof axios.post>;

beforeEach(() => {
  // Mock the network only, so the real user service is tested too.
  get = vi.spyOn(axios, "get").mockResolvedValue({ data: { users: [] } });
  post = vi.spyOn(axios, "post").mockResolvedValue({ data: { user: created } });
});

/** Renders the users page, so refreshing the list is covered, and opens the dialog. */
async function openDialog() {
  renderWithQuery(<UsersPage />);
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: "New user" }));
  await screen.findByRole("dialog", { name: "New user" });
}

async function fillIn(values: typeof input) {
  await userEvent.type(screen.getByLabelText("Name"), values.name);
  await userEvent.type(screen.getByLabelText("Email"), values.email);
  await userEvent.type(screen.getByLabelText("Password"), values.password);
}

const submit = () => userEvent.click(screen.getByRole("button", { name: "Create user" }));

const expectDialogClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

describe("CreateUserDialog", () => {
  test("opens with empty name, email and password fields", async () => {
    await openDialog();
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });

  test("shows an error on each invalid field and sends nothing", async () => {
    await openDialog();
    // Spaces don't count towards the name's length.
    await fillIn({ name: " Al ", email: "not-an-email", password: "1234567" });
    await submit();

    expect(await screen.findByText("Name must be at least 3 characters.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInvalid();
    expect(post).not.toHaveBeenCalled();
  });

  test("accepts a 3 character name and an 8 character password", async () => {
    await openDialog();
    const shortest = { name: "Ali", email: "ali@example.com", password: "12345678" };
    await fillIn(shortest);
    await submit();
    await waitFor(() => expect(post).toHaveBeenCalledExactlyOnceWith("/api/users", shortest));
  });

  test("creates the user, closes and refreshes the list", async () => {
    let resolvePost!: (value: unknown) => void;
    post.mockReturnValue(new Promise((resolve) => (resolvePost = resolve)));
    await openDialog();
    await fillIn(input);
    await submit();

    // The busy button's name also includes its spinner's "Loading" label.
    expect(await screen.findByRole("button", { name: /Creating/ })).toBeDisabled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(post).toHaveBeenCalledExactlyOnceWith("/api/users", input);

    get.mockResolvedValue({ data: { users: [created] } });
    resolvePost({ data: { user: created } });

    await expectDialogClosed();
    expect(await screen.findByRole("cell", { name: input.email })).toBeInTheDocument();
  });

  test("shows a taken email on the email field and stays open", async () => {
    post.mockRejectedValue(
      new AxiosError("Conflict", undefined, undefined, undefined, {
        status: StatusCodes.CONFLICT,
      } as AxiosResponse),
    );
    await openDialog();
    await fillIn(input);
    await submit();

    expect(await screen.findByText("A user with this email already exists.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInvalid();
    expect(screen.getByLabelText("Name")).toHaveValue(input.name);
  });

  test("shows other failures, keeps the values and can be retried", async () => {
    post.mockRejectedValueOnce(new Error("Network Error"));
    await openDialog();
    await fillIn(input);
    await submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't create the user. Please try again.",
    );
    expect(screen.getByLabelText("Email")).toHaveValue(input.email);

    await submit();
    await expectDialogClosed();
    expect(post).toHaveBeenCalledTimes(2);
  });

  test("discards the entered values when cancelled", async () => {
    await openDialog();
    await fillIn(input);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await expectDialogClosed();
    expect(post).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "New user" }));
    await screen.findByRole("dialog");
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });
});
