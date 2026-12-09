import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BriefcaseBusiness, GraduationCap, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/primitives/radio-group";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { en } from "@/shared/strings/en";
import { GOOGLE_SIGN_IN_ENABLED, GoogleIcon } from "@/features/auth/components/AuthShell";
import { StaffAuthFrame } from "@/features/auth/components/StaffAuthFrame";

/** Alt chords, so they work while the cursor is in a field. */
const keyActions = [
  { shortcut: "Alt+H", label: "Home page", to: "/" },
  { shortcut: "Alt+S", label: "Staff sign-in", to: "/login" },
];

const recoverySchema = z.object({
  email: z
    .string()
    .trim()
    .email(en.forgotPassword.emailInvalid)
    .refine(
      (value) => /@(fpt|fe)\.edu\.vn$/i.test(value),
      en.forgotPassword.emailInvalid,
    ),
});
type RecoveryForm = z.infer<typeof recoverySchema>;

/**
 * Password recovery for lecturers and staff, in the same frame as their
 * sign-in page so the two read as one flow.
 */
export function ForgotPasswordRoute() {
  useRouteAnnouncer(en.forgotPassword.pageTitle, en.forgotPassword.title);
  const [role, setRole] = useState("lecturer");
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [showDemoNotice, setShowDemoNotice] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RecoveryForm>({ resolver: zodResolver(recoverySchema) });
  const onSubmit = handleSubmit(() => {
    setShowUnavailable(true);
    setShowDemoNotice(false);
    announce(en.forgotPassword.unavailableMessage, { assertive: true });
  });
  const showGoogleDemo = () => {
    setShowDemoNotice(true);
    setShowUnavailable(false);
    announce(en.auth.demoMessage);
  };

  return (
    <StaffAuthFrame
      titleId="recovery-heading"
      headerLink={{ to: "/login", label: en.forgotPassword.backToLogin, icon: "before" }}
      note={
        <>
          <span className="font-semibold text-foreground">{en.forgotPassword.supportTitle}</span>{" "}
          {en.forgotPassword.supportMessage}
        </>
      }
      keyActions={keyActions}
    >
      <div className="flex flex-col gap-2">
        <h1 id="recovery-heading" tabIndex={-1} className="text-3xl font-semibold tracking-tight outline-none">
          {en.forgotPassword.title}
        </h1>
        <p className="text-muted-foreground">{en.forgotPassword.intro}</p>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">
            {en.forgotPassword.roleLabel}{" "}
            <span aria-hidden className="text-destructive">
              *
            </span>
          </legend>
          <RadioGroup value={role} onValueChange={setRole} className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["lecturer", en.forgotPassword.lecturer, GraduationCap],
                ["staff", en.forgotPassword.staff, BriefcaseBusiness],
              ] as const
            ).map(([value, label, Icon]) => (
              <div
                key={value}
                className="flex items-center gap-2 rounded-md border border-input bg-background px-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/10"
              >
                {/* The dot shows which one is chosen, so the choice never rests on colour alone. */}
                <RadioGroupItem id={`recovery-role-${value}`} value={value} />
                <Label htmlFor={`recovery-role-${value}`} className="min-h-11 flex-1 cursor-pointer">
                  <Icon aria-hidden className="size-4" />
                  {label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>

        <div className="flex flex-col gap-2">
          <Label htmlFor="recovery-email">
            {en.forgotPassword.email}{" "}
            <span aria-hidden className="text-destructive">
              *
            </span>
          </Label>
          <Input
            id="recovery-email"
            type="email"
            autoComplete="email"
            placeholder={en.forgotPassword.emailPlaceholder}
            required
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "recovery-email-error" : "recovery-email-hint"}
            {...register("email")}
          />
          {errors.email ? (
            <p id="recovery-email-error" role="alert" className="text-sm font-medium text-destructive">
              {errors.email.message}
            </p>
          ) : (
            <p id="recovery-email-hint" className="text-sm text-muted-foreground">
              {en.forgotPassword.emailHint}
            </p>
          )}
        </div>

        {showUnavailable ? (
          <Alert>
            <Info aria-hidden />
            <AlertTitle>{en.forgotPassword.unavailableTitle}</AlertTitle>
            <AlertDescription>{en.forgotPassword.unavailableMessage}</AlertDescription>
          </Alert>
        ) : null}

        <Button type="submit" size="xl" className="w-full">
          {en.forgotPassword.submit}
        </Button>
      </form>

      {GOOGLE_SIGN_IN_ENABLED ? (
        <>
          <div className="flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or continue with</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="flex flex-col gap-5">
            <Button type="button" variant="outline" size="xl" className="w-full" onClick={showGoogleDemo}>
              <GoogleIcon /> {en.auth.google}
            </Button>
            {showDemoNotice ? (
              <Alert>
                <Info aria-hidden />
                <AlertTitle>{en.auth.demoTitle}</AlertTitle>
                <AlertDescription>{en.auth.demoMessage}</AlertDescription>
              </Alert>
            ) : null}
          </div>
        </>
      ) : null}
    </StaffAuthFrame>
  );
}
