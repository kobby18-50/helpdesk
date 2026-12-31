import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { createUserSchema, type CreateUserInput } from "core";
import { StatusCodes } from "http-status-codes";
import { AlertCircleIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { createUser } from "@/services/user-service";

const fields = [
  { name: "name", label: "Name", type: "text", autoComplete: "off" },
  { name: "email", label: "Email", type: "email", autoComplete: "off" },
  // "new-password" stops the browser filling in the admin's own password.
  { name: "password", label: "Password", type: "password", autoComplete: "new-password" },
] as const;

/** "New user" button and the modal it opens. */
export function CreateUserDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <PlusIcon data-icon="inline-start" />
        New user
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New user</DialogTitle>
          <DialogDescription>They can sign in with this email and password.</DialogDescription>
        </DialogHeader>
        {/* Unmounts with the dialog content, so the form is empty each time it opens. */}
        <CreateUserForm onCreated={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateUserForm({ onCreated }: { onCreated: () => void }) {
  const queryClient = useQueryClient();
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    // Not on blur: an error appearing then would shift the buttons mid-click.
    mode: "onSubmit",
    defaultValues: { name: "", email: "", password: "" },
  });

  const { mutate, isPending } = useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      // Not awaited: the user exists even if refreshing the list fails.
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      onCreated();
    },
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === StatusCodes.CONFLICT) {
        setError(
          "email",
          { message: "A user with this email already exists." },
          { shouldFocus: true },
        );
      } else {
        setError("root.server", { message: "Couldn't create the user. Please try again." });
      }
    },
  });

  return (
    <form noValidate onSubmit={handleSubmit((values) => mutate(values))}>
      <FieldGroup className="gap-4">
        {errors.root?.server && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}
        {fields.map(({ name, label, type, autoComplete }) => (
          <Controller
            key={name}
            name={name}
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`new-user-${name}`}>{label}</FieldLabel>
                <Input
                  {...field}
                  id={`new-user-${name}`}
                  type={type}
                  autoComplete={autoComplete}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
        ))}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Creating…" : "Create user"}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  );
}
