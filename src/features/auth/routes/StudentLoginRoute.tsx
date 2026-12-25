import { useCallback, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowRight, Check, Info, KeyRound } from "lucide-react";
import type { User } from "@/api/auth";
import { ApiFailure } from "@/api/client";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { FieldError, ShowPasswordToggle, SignInFrame, signInTextLink } from "@/features/auth/components/SignInFrame";
import { useLogin } from "@/features/auth/api/useLogin";
import { getRoleDestination, normalizeSupportedRole } from "@/features/auth/roleRouting";
import { useAuthStore } from "@/features/auth/store/authStore";
import { FaceSignInPanel } from "@/features/auth/face/FaceSignInPanel";
import { faceSignInCopy } from "@/features/auth/face/faceSignInCopy";
import { faceSignInOffered } from "@/features/auth/face/faceSignInFailure";
import { studentLoginCopy } from "@/features/auth/studentLoginCopy";

const t = studentLoginCopy;

/** Built when the page opens, so its messages are in the language chosen then. */
const studentLoginSchema = () =>
  z.object({
    identifier: z.string().trim().min(1, t.identifierRequired),
    password: z.string().min(1, t.passwordRequired),
  });

type StudentLoginForm = z.infer<ReturnType<typeof studentLoginSchema>>;

/** Alt chords, so they work while the cursor is in a field. */
const keyActions = () => [
  { shortcut: "Alt+H", label: t.keys.home, to: "/" },
  { shortcut: "Alt+S", label: t.keys.staff, to: "/login" },
];

function describeLoginError(error: unknown) {
  if (error instanceof ApiFailure) {
    if (error.detail.kind === "unauthorized") {
      return t.errInvalid;
    }
    if (error.detail.kind === "network") {
      return t.errNetwork;
    }
  }
  return t.errServer;
}

export function getStudentPostLoginDestination(requestedPath?: string) {
  return getRoleDestination("student", requestedPath) ?? "/home";
}

/**
 * The student sign-in: two fields and one button, large type, the
 * Accessibility card to set text size and colours before typing, and every
 * other way out (home, staff sign-in, password help) written as plain links.
 */
export function StudentLoginRoute({
  displayControls,
}: {
  /** The Accessibility card; the router passes it in, since features do not import each other. */
  displayControls?: ReactNode;
}) {
  useRouteAnnouncer(t.pageTitle, t.title);
  const [schema] = useState(studentLoginSchema);
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useAuthStore((state) => state.logout);
  const loginMutation = useLogin();
  const [accountError, setAccountError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [faceOffered] = useState(faceSignInOffered);
  const [faceSigningIn, setFaceSigningIn] = useState(false);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<StudentLoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: "", password: "" },
  });

  const serverError = loginMutation.isError
    ? describeLoginError(loginMutation.error)
    : null;
  const visibleError = accountError ?? serverError;

  const openStudentPages = (user: User) => {
    if (normalizeSupportedRole(user.role) !== "student") {
      logout();
      const message = t.notStudent;
      setAccountError(message);
      announce(message, { assertive: true });
      return;
    }
    const from = (location.state as { from?: string } | null)?.from;
    navigate(getStudentPostLoginDestination(from), { replace: true });
  };
  const focusPasswordForm = useCallback(() => setFocus("identifier"), [setFocus]);

  const onSubmit = handleSubmit((values) => {
    setAccountError(null);
    loginMutation.mutate(
      { ...values, remember: false },
      {
        onSuccess: openStudentPages,
        onError: (error) => announce(describeLoginError(error), { assertive: true }),
      },
    );
  });

  return (
    <SignInFrame
      displayControls={displayControls}
      keyActions={keyActions()}
      titleId="student-login-title"
      eyebrow={t.eyebrow}
      title={t.title}
      intro={<p>{t.intro}</p>}
      aside={{
        titleId: "student-login-after",
        title: t.afterTitle,
        image: "/assets/landing/inclusive-learning.png",
        children: (
          <>
            <ul className="flex flex-col gap-4">
              {t.after.map((item) => (
                <li key={item} className="flex items-start gap-3 leading-relaxed">
                  <Check aria-hidden className="mt-1 size-6 shrink-0" strokeWidth={3} />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-col gap-1 border-t-2 border-background pt-6">
              <p>{t.staffQuestion}</p>
              <Link to="/login" className={signInTextLink}>
                {t.staffLink}
              </Link>
            </div>
          </>
        ),
      }}
    >
      {faceOffered ? (
        <>
          <FaceSignInPanel
            disabled={loginMutation.isPending}
            onSignedIn={openStudentPages}
            onSigningInChange={setFaceSigningIn}
            onUsePassword={focusPasswordForm}
          />
          <h2 className="border-t-2 border-border pt-8 text-2xl font-extrabold tracking-tight">{faceSignInCopy.passwordTitle}</h2>
        </>
      ) : null}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Label htmlFor="student-identifier">
            <span className="text-lg font-bold">{t.identifier}</span>
          </Label>
          <p id="student-identifier-hint" className="text-base leading-relaxed">
            {t.identifierHint}
          </p>
          <Input
            id="student-identifier"
            autoComplete="username"
            required
            aria-invalid={Boolean(errors.identifier)}
            aria-describedby={
              errors.identifier ? "student-identifier-error student-identifier-hint" : "student-identifier-hint"
            }
            {...register("identifier")}
          />
          {errors.identifier ? <FieldError id="student-identifier-error">{errors.identifier.message}</FieldError> : null}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="student-password">
            <span className="text-lg font-bold">{t.password}</span>
          </Label>
          <Input
            id="student-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "student-password-error" : undefined}
            {...register("password")}
          />
          {errors.password ? <FieldError id="student-password-error">{errors.password.message}</FieldError> : null}
          {/* After the field, so Tab reaches the password before the toggle. */}
          <ShowPasswordToggle
            controls="student-password"
            shown={showPassword}
            onToggle={() => setShowPassword((value) => !value)}
          />
        </div>

        {visibleError ? (
          <Alert variant="destructive">
            <Info aria-hidden />
            <AlertTitle>{t.errorTitle}</AlertTitle>
            <AlertDescription>{visibleError}</AlertDescription>
          </Alert>
        ) : null}

        <Button type="submit" size="xl" disabled={loginMutation.isPending || faceSigningIn}>
          <span className="text-lg font-bold">{loginMutation.isPending ? t.submitting : t.submit}</span>
          {loginMutation.isPending ? null : <ArrowRight aria-hidden />}
        </Button>
      </form>

      <div className="flex gap-3 border-t-2 border-border pt-6">
        <KeyRound aria-hidden className="mt-1 size-6 shrink-0" />
        <p className="leading-relaxed">
          <span className="font-bold">{t.forgotTitle}</span> {t.forgotBody}
        </p>
      </div>
    </SignInFrame>
  );
}
