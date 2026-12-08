import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { CircleAlert, CircleCheck, Eye, EyeOff, Info } from "lucide-react";
import { changePassword } from "@/api/auth";
import { ApiFailure } from "@/api/client";
import { describeError } from "@/app/providers";
import { announce } from "@/shared/a11y/announcer";
import { cn } from "@/shared/ui/cn";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";

/** Every word the form shows or speaks; the page that hosts it chooses the language. */
export interface ChangePasswordCopy {
  current: string;
  next: string;
  nextHint: string;
  confirm: string;
  showPasswords: string;
  submit: string;
  submitting: string;
  currentRequired: string;
  nextRequired: string;
  confirmRequired: string;
  mismatch: string;
  sameAsCurrent: string;
  errorTitle: string;
  /** Said when the Backend refuses without giving its own reason. */
  refused: string;
  successTitle: string;
  success: string;
}

/**
 * The Backend publishes no password rules, so the form checks only what it can
 * know: nothing empty, the two new entries match, and the new one is new. Any
 * rule the Backend enforces comes back as its own message, shown under the form.
 */
const formSchema = (copy: ChangePasswordCopy) =>
  z
    .object({
      currentPassword: z.string().min(1, copy.currentRequired),
      newPassword: z.string().min(1, copy.nextRequired),
      confirmPassword: z.string().min(1, copy.confirmRequired),
    })
    .superRefine((values, context) => {
      if (values.newPassword && values.newPassword === values.currentPassword) {
        context.addIssue({ code: "custom", path: ["newPassword"], message: copy.sameAsCurrent });
      }
      if (values.confirmPassword && values.confirmPassword !== values.newPassword) {
        context.addIssue({ code: "custom", path: ["confirmPassword"], message: copy.mismatch });
      }
    });

type FormValues = z.infer<ReturnType<typeof formSchema>>;

function describeRefusal(error: unknown, copy: ChangePasswordCopy) {
  // A 401 here is a wrong current password far more often than an ended
  // session, so "session expired" would send the user the wrong way.
  if (error instanceof ApiFailure && error.detail.kind === "unauthorized" && !error.serverMessage) {
    return copy.refused;
  }
  return describeError(error);
}

/**
 * The one change-password form, for every role: current password, new
 * password, and the new one again. `student` is the large, high-contrast look
 * of the student pages; `workspace` is the compact look of the staff tools.
 *
 * Passwords stay in the fields and the request body only. They are never
 * announced, logged or put in a URL, and the fields are emptied after a change.
 */
export function ChangePasswordForm({
  copy,
  variant,
}: {
  copy: ChangePasswordCopy;
  variant: "student" | "workspace";
}) {
  const id = useId();
  const [schema] = useState(() => formSchema(copy));
  const [shown, setShown] = useState(false);
  const student = variant === "student";
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword }),
    onSuccess: () => {
      reset();
      announce(copy.success);
    },
    onError: (error) => announce(`${copy.errorTitle}. ${describeRefusal(error, copy)}`, { assertive: true }),
  });

  const fields = [
    { name: "currentPassword", label: copy.current, autoComplete: "current-password", hint: null },
    { name: "newPassword", label: copy.next, autoComplete: "new-password", hint: copy.nextHint },
    { name: "confirmPassword", label: copy.confirm, autoComplete: "new-password", hint: null },
  ] as const;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className={cn("flex flex-col", student ? "gap-6" : "gap-5")}
    >
      {fields.map((field) => {
        const fieldId = `${id}-${field.name}`;
        const error = errors[field.name]?.message;
        const describedBy =
          [error ? `${fieldId}-error` : null, field.hint ? `${fieldId}-hint` : null].filter(Boolean).join(" ") ||
          undefined;
        return (
          <div key={field.name} className="flex flex-col gap-2">
            <Label htmlFor={fieldId}>
              <span className={student ? "text-xl font-bold" : undefined}>{field.label}</span>
            </Label>
            {field.hint ? (
              <p
                id={`${fieldId}-hint`}
                className={student ? "text-lg leading-relaxed" : "text-sm text-muted-foreground"}
              >
                {field.hint}
              </p>
            ) : null}
            <Input
              id={fieldId}
              type={shown ? "text" : "password"}
              autoComplete={field.autoComplete}
              required
              size={student ? "exam" : "default"}
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy}
              {...register(field.name)}
            />
            {error ? (
              <p
                id={`${fieldId}-error`}
                role="alert"
                className={cn(
                  "flex items-center gap-2 text-destructive",
                  student ? "text-lg font-bold leading-relaxed" : "text-sm font-medium",
                )}
              >
                <CircleAlert aria-hidden className={cn("shrink-0", student ? "size-6" : "size-4")} />
                {error}
              </p>
            ) : null}
          </div>
        );
      })}

      {/* After the fields, so Tab reaches all three before the toggle. One fixed name; the pressed state says whether they are shown. */}
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
        className={cn(
          "inline-flex min-h-11 items-center gap-2 self-start rounded-md px-1 font-bold underline decoration-2 underline-offset-4 hover:decoration-4 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring",
          student ? "text-lg" : "text-sm",
        )}
      >
        {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        {copy.showPasswords}
      </button>

      {mutation.isError ? (
        <Alert variant="destructive">
          <Info aria-hidden />
          <AlertTitle>{copy.errorTitle}</AlertTitle>
          <AlertDescription>{describeRefusal(mutation.error, copy)}</AlertDescription>
        </Alert>
      ) : null}

      {/* Spoken once through announce(); no live role here, or a screen reader would say it twice. */}
      {mutation.isSuccess ? (
        <div
          data-testid="change-password-success"
          className={cn(
            "flex items-start gap-3 rounded-lg border-foreground p-4",
            student ? "border-4 text-xl" : "border-2 text-sm",
          )}
        >
          <CircleCheck aria-hidden className={cn("mt-0.5 shrink-0", student ? "size-7" : "size-5")} />
          <p>
            <span className="font-bold">{copy.successTitle}.</span> {copy.success}
          </p>
        </div>
      ) : null}

      <Button type="submit" size={student ? "xl" : "exam"} className="self-start" disabled={mutation.isPending}>
        <span className={student ? "text-lg font-bold" : undefined}>
          {mutation.isPending ? copy.submitting : copy.submit}
        </span>
      </Button>
    </form>
  );
}
