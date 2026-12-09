import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Info } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { ApiFailure } from "@/api/client";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { en } from "@/shared/strings/en";
import { GOOGLE_SIGN_IN_ENABLED, GoogleIcon } from "@/features/auth/components/AuthShell";
import { StaffAuthFrame } from "@/features/auth/components/StaffAuthFrame";
import { useLogin } from "@/features/auth/api/useLogin";
import { getRoleDestination } from "@/features/auth/roleRouting";
import { useAuthStore } from "@/features/auth/store/authStore";

const loginFormSchema = z.object({
  identifier: z.string().trim().min(1, en.auth.errIdentifierRequired),
  password: z.string().min(1, en.auth.errPasswordRequired),
  remember: z.boolean(),
});
type LoginForm = z.infer<typeof loginFormSchema>;

const UNSUPPORTED_ROLE = "This account role is not supported by this web application.";

/** Alt chords, so they work while the cursor is in a field. */
const keyActions = [
  { shortcut: "Alt+H", label: "Home page", to: "/" },
  { shortcut: "Alt+S", label: "Student sign-in", to: "/student/login" },
];

function describeLoginError(error: unknown) {
  if (error instanceof ApiFailure) {
    if (error.serverMessage) return error.serverMessage;
    if (error.detail.kind === "unauthorized") return en.auth.errInvalid;
    if (error.detail.kind === "network") return en.auth.errNetwork;
  }
  return en.auth.errServer;
}

export function getPostLoginDestination(role: string, requestedPath?: string) {
  return getRoleDestination(role, requestedPath);
}

/**
 * The sign-in for lecturers, examiners, staff and administrators: a standard,
 * quiet login for sighted staff. Labels, required fields, spoken errors and the
 * student link stay, so it still works with a keyboard and a screen reader.
 */
export function LoginRoute() {
  useRouteAnnouncer(en.auth.pageTitle, en.auth.title);
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLogin();
  const logout = useAuthStore((state) => state.logout);
  const [showPassword, setShowPassword] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { identifier: "", password: "", remember: false },
  });
  const serverError = loginMutation.isError
    ? describeLoginError(loginMutation.error)
    : null;
  const visibleError = roleError ?? serverError;
  const onSubmit = handleSubmit((values) => {
    setRoleError(null);
    loginMutation.mutate(values, {
      onSuccess: (user) => {
        const from = (location.state as { from?: string } | null)?.from;
        const destination = getPostLoginDestination(user.role, from);
        if (!destination) {
          logout();
          // Written on the page as well as spoken, so nobody is left guessing.
          setRoleError(UNSUPPORTED_ROLE);
          announce(UNSUPPORTED_ROLE, { assertive: true });
          return;
        }
        navigate(destination, { replace: true });
      },
      onError: (error) =>
        announce(describeLoginError(error), { assertive: true }),
    });
  });
  const showGoogleDemo = () =>
    announce("Google sign-in will be available when identity integration is enabled.");

  return (
    <StaffAuthFrame
      titleId="login-heading"
      headerLink={{ to: "/student/login", label: "Student? Use the accessible sign-in", icon: "after" }}
      note="Accounts are provided by your university. Contact Student Services or campus IT if you need account support."
      keyActions={keyActions}
    >
            <div className="flex flex-col gap-2">
              <h1 id="login-heading" className="text-3xl font-semibold tracking-tight outline-none">
                Welcome back
              </h1>
              <p className="text-muted-foreground">Sign in to your LearnAble staff workspace.</p>
            </div>

            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Label htmlFor="identifier">{en.auth.identifier}</Label>
                <Input
                  id="identifier"
                  autoComplete="username"
                  placeholder={en.auth.identifierPlaceholder}
                  required
                  aria-invalid={Boolean(errors.identifier)}
                  aria-describedby={errors.identifier ? "identifier-error" : undefined}
                  {...register("identifier")}
                />
                {errors.identifier ? (
                  <p id="identifier-error" role="alert" className="text-sm font-medium text-destructive">
                    {errors.identifier.message}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-4">
                  <Label htmlFor="password">{en.auth.password}</Label>
                  <Link
                    to="/forgot-password"
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {en.auth.forgotPassword}
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="pr-10"
                    required
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    {...register("password")}
                  />
                  <button
                    type="button"
                    aria-label={en.auth.showPassword}
                    aria-pressed={showPassword}
                    aria-controls="password"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center rounded-e-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {showPassword ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                  </button>
                </div>
                {errors.password ? (
                  <p id="password-error" role="alert" className="text-sm font-medium text-destructive">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Controller
                name="remember"
                control={control}
                render={({ field }) => (
                  <div className="flex min-h-11 items-center gap-2">
                    <Checkbox
                      id="remember"
                      checked={field.value}
                      onCheckedChange={(checked) => field.onChange(checked === true)}
                    />
                    <Label htmlFor="remember" className="font-normal">
                      {en.auth.remember}
                    </Label>
                  </div>
                )}
              />

              {visibleError ? (
                <Alert variant="destructive">
                  <Info aria-hidden />
                  <AlertTitle>{en.common.error}</AlertTitle>
                  <AlertDescription>{visibleError}</AlertDescription>
                </Alert>
              ) : null}

              <Button type="submit" size="xl" className="w-full" disabled={loginMutation.isPending}>
                {loginMutation.isPending ? en.auth.submitting : en.auth.submit}
              </Button>
            </form>

            {GOOGLE_SIGN_IN_ENABLED ? (
              <>
                <div className="flex items-center gap-3" aria-hidden>
                  <span className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">or continue with</span>
                  <span className="h-px flex-1 bg-border" />
                </div>

                <Button type="button" variant="outline" size="xl" className="w-full" onClick={showGoogleDemo}>
                  <GoogleIcon />
                  Continue with university Google account
                </Button>
              </>
            ) : null}
    </StaffAuthFrame>
  );
}
