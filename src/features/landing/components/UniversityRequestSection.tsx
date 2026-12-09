import { useEffect, useRef, useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Info,
  Building2,
  UserRound,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { ApiFailure } from "@/api/client";
import {
  composeRequestMessage,
  submitContactRequest,
} from "@/api/universityContact";
import { cta, sectionTitle } from "@/features/landing/components/publicStyles";
import { universityRequest as t } from "@/features/landing/universityRequestContent";
import { announce } from "@/shared/a11y/announcer";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { cn } from "@/shared/ui/cn";

/** Built per mount, so the messages follow the language the page opened in. */
function requestSchema() {
  const required = (message: string) => z.string().trim().min(1, message);
  return z.object({
    universityName: required(t.errors.universityName).max(
      250,
      t.errors.universityNameLong,
    ),
    universityCode: required(t.errors.universityCode).regex(
      /^[A-Za-z0-9._-]{2,20}$/,
      t.errors.universityCodeFormat,
    ),
    contactName: required(t.errors.contactName).max(
      150,
      t.errors.contactNameLong,
    ),
    contactEmail: z
      .string()
      .trim()
      .max(254, t.errors.contactEmail)
      .email(t.errors.contactEmail),
    contactPhone: z
      .string()
      .transform((value) => value.replace(/[\s.-]/g, ""))
      .pipe(z.string().regex(/^0\d{9}$/, t.errors.contactPhone)),
    consent: z.boolean().refine(Boolean, t.errors.consent),
  });
}
type RequestForm = z.input<ReturnType<typeof requestSchema>>;
type RequestValues = z.output<ReturnType<typeof requestSchema>>;

const emptyForm: RequestForm = {
  universityName: "",
  universityCode: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  consent: false,
};

const describeFailure = (error: unknown) =>
  error instanceof ApiFailure &&
  error.detail.kind === "server" &&
  error.detail.status === 429
    ? t.tooMany
    : t.failed;

/** An error in words next to its field, with an icon so it never relies on red alone. */
function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id}
      className="flex items-center gap-2 text-base font-bold leading-relaxed text-destructive"
    >
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      {children}
    </p>
  );
}

/**
 * FR-62: a university registers its interest from the home page, without an
 * account. The request reaches the admin's list as "New".
 */
export function UniversityRequestSection({
  titled = true,
}: { titled?: boolean } = {}) {
  const [schema] = useState(requestSchema);
  const [receipt, setReceipt] = useState<{ email: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RequestForm, unknown, RequestValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyForm,
  });

  useEffect(() => {
    if (receipt) doneHeading.current?.focus();
  }, [receipt]);

  const onSubmit = handleSubmit(
    async (values) => {
      setFailure(null);
      setSending(true);
      try {
        await submitContactRequest({
          universityName: values.universityName,
          contactName: values.contactName,
          contactEmail: values.contactEmail,
          contactPhone: values.contactPhone,
          // The form asks only what setting the university up needs; the rest stays empty.
          message: composeRequestMessage({
            universityCode: values.universityCode,
            address: "",
            website: "",
            contactPosition: "",
            expectedStudents: "",
            subjects: "",
            consent: values.consent,
            notes: "",
          }),
        });
        setReceipt({ email: values.contactEmail });
        announce(t.successTitle);
      } catch (error) {
        const message = describeFailure(error);
        setFailure(message);
        announce(message, { assertive: true });
      } finally {
        setSending(false);
      }
    },
    // The first invalid field takes focus; this says how many there are.
    (invalid) =>
      announce(t.errors.summary(Object.keys(invalid).length), {
        assertive: true,
      }),
  );

  const describedBy = (name: keyof RequestForm, hint = false) =>
    [hint && `register-${name}-hint`, errors[name] && `register-${name}-error`]
      .filter(Boolean)
      .join(" ") || undefined;

  const field = (
    name: Exclude<keyof RequestForm, "consent">,
    label: string,
    options: {
      required?: boolean;
      hint?: string;
      type?: string;
      autoComplete?: string;
      inputMode?: "tel" | "email";
    } = {},
  ) => {
    const id = `register-${name}`;
    const error = errors[name]?.message;
    const common = {
      id,
      "aria-invalid": Boolean(error),
      "aria-describedby": describedBy(name, Boolean(options.hint)),
      "aria-required": options.required || undefined,
      ...register(name),
    };
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>
          <span className="text-lg leading-relaxed font-bold">
            {label}{" "}
            <span className="text-base font-semibold text-muted-foreground">
              ({options.required ? t.required : t.optional})
            </span>
          </span>
        </Label>
        <Input
          size="exam"
          type={options.type ?? "text"}
          autoComplete={options.autoComplete}
          inputMode={options.inputMode}
          {...common}
        />
        {options.hint ? (
          <p
            id={`${id}-hint`}
            className="text-sm leading-relaxed text-muted-foreground"
          >
            {options.hint}
          </p>
        ) : null}
        {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
      </div>
    );
  };

  return (
    <section
      aria-labelledby="register-university-title"
      id="register-university"
      className="flex flex-col gap-6 scroll-mt-6"
    >
      {/* On its own page the page heading says this already; the form still gets its h2. */}
      <div
        className={cn("flex max-w-3xl flex-col gap-3", !titled && "sr-only")}
      >
        <h2 id="register-university-title" className={sectionTitle}>
          {t.sectionTitle}
        </h2>
        {titled ? (
          <p className="text-xl leading-relaxed">{t.sectionIntro}</p>
        ) : null}
      </div>

      <div className="public-registration-layout">
        <section
          className="public-registration-aside"
          aria-labelledby="registration-next-title"
        >
          <div className="public-registration-aside-icon">
            <GraduationCap aria-hidden className="size-8" />
          </div>
          <h3 id="registration-next-title" className="text-2xl font-semibold">
            {t.nextTitle}
          </h3>
          <ol className="public-registration-steps">
            {t.nextSteps.map((step, index) => (
              <li key={step.title}>
                <span aria-hidden>{index + 1}</span>
                <div>
                  <h4 className="text-lg font-semibold">{step.title}</h4>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="public-registration-privacy">
            <ShieldCheck aria-hidden className="size-6 shrink-0" />
            <div>
              <h4 className="font-semibold">{t.privacyTitle}</h4>
              <p>{t.privacyBody}</p>
            </div>
          </div>
        </section>
        <div className="public-registration rounded-xl border border-border bg-card text-card-foreground">
          {receipt ? (
            <div className="flex flex-col items-start gap-5 p-8">
              <h3
                ref={doneHeading}
                tabIndex={-1}
                className="flex items-center gap-3 text-3xl font-semibold tracking-tight"
              >
                <CircleCheck
                  aria-hidden
                  className="size-9 shrink-0"
                  strokeWidth={3}
                />
                {t.successTitle}
              </h3>
              <p className="max-w-3xl text-xl leading-relaxed">
                {t.successBody(receipt.email)}
              </p>
              <button
                type="button"
                className={cn(cta.base, cta.secondary)}
                onClick={() => {
                  reset(emptyForm);
                  setReceipt(null);
                }}
              >
                {t.another}
              </button>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={onSubmit}
              className="public-registration-form"
            >
              <div className="public-registration-form-heading">
                <h3 className="text-2xl font-semibold">{t.formTitle}</h3>
                <p>{t.formIntro}</p>
                <p className="text-sm text-muted-foreground">
                  {t.requiredNote}
                </p>
              </div>

              <fieldset className="public-registration-fields grid gap-5 md:grid-cols-2">
                <legend className="public-registration-legend">
                  <Building2 aria-hidden className="size-6" />
                  <span>{t.groups.university}</span>
                </legend>
                <p className="text-base text-muted-foreground md:col-span-2">
                  {t.groupHints.university}
                </p>
                {field("universityName", t.fields.universityName, {
                  required: true,
                  autoComplete: "organization",
                })}
                {field("universityCode", t.fields.universityCode, {
                  required: true,
                  hint: t.fields.universityCodeHint,
                })}
              </fieldset>

              <fieldset className="public-registration-fields grid gap-5 md:grid-cols-2">
                <legend className="public-registration-legend">
                  <UserRound aria-hidden className="size-6" />
                  <span>{t.groups.contact}</span>
                </legend>
                <p className="text-base text-muted-foreground md:col-span-2">
                  {t.groupHints.contact}
                </p>
                {field("contactName", t.fields.contactName, {
                  required: true,
                  autoComplete: "name",
                })}
                {field("contactEmail", t.fields.contactEmail, {
                  required: true,
                  hint: t.fields.contactEmailHint,
                  type: "email",
                  inputMode: "email",
                  autoComplete: "email",
                })}
                {field("contactPhone", t.fields.contactPhone, {
                  required: true,
                  hint: t.fields.contactPhoneHint,
                  type: "tel",
                  inputMode: "tel",
                  autoComplete: "tel",
                })}
              </fieldset>

              <div className="public-registration-consent">
                <Controller
                  control={control}
                  name="consent"
                  render={({ field: consent }) => (
                    <div className="flex min-h-11 items-start gap-4">
                      <Checkbox
                        id="register-consent"
                        ref={consent.ref}
                        checked={consent.value}
                        onCheckedChange={(checked) =>
                          consent.onChange(checked === true)
                        }
                        onBlur={consent.onBlur}
                        aria-invalid={Boolean(errors.consent)}
                        aria-describedby={
                          errors.consent ? "register-consent-error" : undefined
                        }
                        aria-required
                        className="mt-1 size-6"
                      />
                      <Label
                        htmlFor="register-consent"
                        className="cursor-pointer"
                      >
                        <span className="text-lg leading-relaxed font-bold">
                          {t.fields.consent}{" "}
                          <span className="text-base font-semibold text-muted-foreground">
                            ({t.required})
                          </span>
                        </span>
                      </Label>
                    </div>
                  )}
                />
                {errors.consent?.message ? (
                  <FieldError id="register-consent-error">
                    {errors.consent.message}
                  </FieldError>
                ) : null}
              </div>

              {failure ? (
                <Alert variant="destructive">
                  <Info aria-hidden />
                  <AlertTitle>{t.failTitle}</AlertTitle>
                  <AlertDescription>{failure}</AlertDescription>
                </Alert>
              ) : null}

              <div className="public-registration-submit">
                <Button
                  type="submit"
                  size="xl"
                  disabled={sending}
                  className="self-start"
                >
                  <span className="text-lg font-bold">
                    {sending ? t.submitting : t.submit}
                  </span>
                  {sending ? null : <ArrowRight aria-hidden />}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
