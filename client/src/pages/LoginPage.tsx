import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { signIn, useSession } from "../lib/auth-client";

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginValues = z.infer<typeof loginSchema>;

type LocationState = { from?: { pathname: string } } | null;

// Red border when invalid (aria-invalid="true"), focused or not.
const inputClass =
  "w-full rounded-md border border-gray-300 px-3 py-2 font-normal outline-none " +
  "focus:border-gray-800 focus:ring-1 focus:ring-gray-800 " +
  "aria-invalid:border-red-700 aria-invalid:ring-1 aria-invalid:ring-red-700 " +
  "aria-invalid:focus:border-red-700 aria-invalid:focus:ring-red-700";

const fieldErrorClass = "text-[0.8125rem] font-normal text-red-700";

export function LoginPage() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState)?.from?.pathname ?? "/";

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    // Validate when a field loses focus, then re-check on every keystroke.
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  if (isPending) return <p className="mt-16 text-center text-gray-500">Loading…</p>;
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
    <main className="flex justify-center px-4 py-24">
      <form
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-gray-200 bg-white p-8"
        noValidate
        onSubmit={handleSubmit(onSubmit)}
      >
        <h1 className="text-xl font-semibold">Sign in to Helpdesk</h1>
        {errors.root?.server && (
          <p className="text-sm text-red-700" role="alert">
            {errors.root.server.message}
          </p>
        )}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Email
          <input
            type="email"
            autoComplete="email"
            autoFocus
            className={inputClass}
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          {errors.email && <span className={fieldErrorClass}>{errors.email.message}</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Password
          <input
            type="password"
            autoComplete="current-password"
            className={inputClass}
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          {errors.password && <span className={fieldErrorClass}>{errors.password.message}</span>}
        </label>
        <button
          type="submit"
          className="cursor-pointer rounded-md bg-gray-800 px-4 py-2 font-medium text-white hover:bg-gray-700 disabled:cursor-default disabled:opacity-60"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
