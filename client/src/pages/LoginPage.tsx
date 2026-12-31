import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { signIn, useSession } from "@/lib/auth-client";

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginValues = z.infer<typeof loginSchema>;

type LocationState = { from?: { pathname: string } } | null;

export function LoginPage() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState)?.from?.pathname ?? "/";

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    // Validate when a field loses focus, then re-check on every keystroke.
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  if (isPending) return <LoginSkeleton />;
  if (session) return <Navigate to={from} replace />;

  async function onSubmit(values: LoginValues) {
    const { error } = await signIn.email(values);
    if (error) {
      setError("root.server", {
        message: error.message ?? "Sign in failed. Please try again.",
      });
      return;
    }
    navigate(from, { replace: true });
  }

  return (
    <main className="flex min-h-svh items-start justify-center bg-muted px-4 py-24">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Sign in to Helpdesk</CardTitle>
          <CardDescription>Enter your email and password to continue.</CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit(onSubmit)}>
            <FieldGroup>
              {errors.root?.server && (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertDescription>{errors.root.server.message}</AlertDescription>
                </Alert>
              )}
              <Controller
                name="email"
                control={control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="login-email">Email</FieldLabel>
                    <Input
                      {...field}
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      autoFocus
                      aria-invalid={fieldState.invalid}
                    />
                    {/* Always rendered so an error appearing on blur doesn't shift the
                        submit button mid-click (the click would then land off the button). */}
                    <div className="min-h-5">
                      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                    </div>
                  </Field>
                )}
              />
              <Controller
                name="password"
                control={control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="login-password">Password</FieldLabel>
                    <Input
                      {...field}
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      aria-invalid={fieldState.invalid}
                    />
                    {/* Always rendered so an error appearing on blur doesn't shift the
                        submit button mid-click (the click would then land off the button). */}
                    <div className="min-h-5">
                      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                    </div>
                  </Field>
                )}
              />
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Spinner data-icon="inline-start" />}
                {isSubmitting ? "Signing in…" : "Sign in"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

/** Placeholder for the sign-in card shown while the session loads. */
function LoginSkeleton() {
  return (
    <main className="flex min-h-svh items-start justify-center bg-muted px-4 py-24">
      <Card role="status" aria-label="Loading" className="w-full max-w-sm">
        <CardHeader>
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-5 w-64" />
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {/* Email (mb-7 matches the space the form reserves for an error) */}
            <Field>
              <Skeleton className="h-5 max-w-20" />
              <Skeleton className="mb-7 h-8" />
            </Field>
            {/* Password */}
            <Field>
              <Skeleton className="h-5 max-w-20" />
              <Skeleton className="mb-7 h-8" />
            </Field>
            {/* Submit button */}
            <Skeleton className="h-8 w-full" />
          </FieldGroup>
        </CardContent>
      </Card>
    </main>
  );
}
