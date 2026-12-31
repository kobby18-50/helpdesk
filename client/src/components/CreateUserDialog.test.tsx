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

/** The error axios rejects with when the API answers with `{ error: message }`. */
function apiError(status: StatusCodes, message: string) {
  return new AxiosError(message, undefined, undefined, undefined, {
    status,
    data: { error: message },
  } as AxiosResponse);
}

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

  test("shows no errors when fields are left empty or invalid, until submitted", async () => {
    const user = userEvent.setup();
    await openDialog();
    await user.click(screen.getByLabelText("Name"));
    await user.tab();
    expect(screen.getByLabelText("Email")).toHaveFocus();
    await user.keyboard("not-an-email");
    await user.tab();
    expect(screen.getByLabelText("Password")).toHaveFocus();
    await user.keyboard("short");
    await user.tab();
    expect(screen.getByLabelText("Password")).not.toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await submit();
    // One for each field.
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(3));
  });

  test("clears a field's error as soon as its value becomes valid", async () => {
    await openDialog();
    await submit();
    const nameError = "Name must be at least 3 characters.";
    expect(await screen.findByText(nameError)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Name"), "Al");
    expect(screen.getByText(nameError)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Name"), "i");
    await waitFor(() => expect(screen.queryByText(nameError)).not.toBeInTheDocument());
    expect(screen.getByLabelText("Name")).toBeValid();
    // The other fields are still empty, so they keep their errors.
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters.")).toBeInTheDocument();
  });

  test("sends the name trimmed and the email in lower case", async () => {
    await openDialog();
    await fillIn({ ...input, name: "  Nia New  ", email: "Nia@Example.COM" });
    await submit();
    await waitFor(() => expect(post).toHaveBeenCalledExactlyOnceWith("/api/users", input));
  });

  test("closes after creating the user even if refreshing the list fails", async () => {
    await openDialog();
    get.mockRejectedValue(apiError(StatusCodes.INTERNAL_SERVER_ERROR, "Internal Server Error"));
    await fillIn(input);
    await submit();

    await expectDialogClosed();
    expect(post).toHaveBeenCalledOnce();
    expect(await screen.findByText("Couldn't load users. Please try again.")).toBeInTheDocument();
  });

  test("focuses a taken email, and creates the user once it is changed", async () => {
    post.mockRejectedValueOnce(
      apiError(StatusCodes.CONFLICT, "A user with this email already exists."),
    );
    await openDialog();
    await fillIn(input);
    await submit();
    const email = screen.getByLabelText("Email");
    await screen.findByText("A user with this email already exists.");
    await waitFor(() => expect(email).toHaveFocus());

    await userEvent.clear(email);
    await userEvent.type(email, "nia.new@example.com");
    await submit();

    await expectDialogClosed();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith("/api/users", { ...input, email: "nia.new@example.com" });
  });

  test("shows a server error above the form, not on a field, and keeps the values", async () => {
    post.mockRejectedValueOnce(
      apiError(StatusCodes.INTERNAL_SERVER_ERROR, "Internal Server Error"),
    );
    await openDialog();
    await fillIn(input);
    await submit();

    // The only alert, so no field shows an error.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't create the user. Please try again.",
    );
    expect(screen.getByLabelText("Name")).toHaveValue(input.name);
    expect(screen.getByLabelText("Email")).toHaveValue(input.email);
    expect(screen.getByLabelText("Password")).toHaveValue(input.password);

    await submit();
    await expectDialogClosed();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith("/api/users", input);
  });
});
