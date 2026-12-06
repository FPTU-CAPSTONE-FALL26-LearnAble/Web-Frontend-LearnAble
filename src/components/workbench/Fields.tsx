import { Label } from "@/shared/ui/primitives/label";
import { Input } from "@/shared/ui/primitives/input";
import { Textarea } from "@/shared/ui/primitives/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { useId, type ReactNode } from "react";
export function ChoiceField({
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = "Select an option",
  visuallyHiddenLabel = false,
  size = "default",
}: {
  label: string;
  value: string;
  options: (string | { value: string; label: string; leading?: ReactNode })[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  visuallyHiddenLabel?: boolean;
  size?: "default" | "exam";
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label
        htmlFor={id}
        className={visuallyHiddenLabel ? "sr-only" : undefined}
      >
        {label}
      </Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} size={size} className="min-h-11 w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => {
            const item =
              typeof option === "string"
                ? { value: option, label: option }
                : option;
            return (
              <SelectItem key={item.value} value={item.value}>
                {"leading" in item && item.leading ? <span className="flex min-w-0 items-center gap-2">{item.leading}<span className="truncate">{item.label}</span></span> : item.label}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}
export function TextField({
  label,
  value,
  onChange,
  multiline = false,
  error,
  placeholder,
  visuallyHiddenLabel = false,
  size = "default",
  disabled = false,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  type?: string;
  placeholder?: string;
  min?: string;
  max?: string;
  step?: string;
  disabled?: boolean;
  error?: string;
  visuallyHiddenLabel?: boolean;
  size?: "default" | "exam";
}) {
  const id = label.toLowerCase().replace(/\W+/g, "-");
  return (
    <div className="space-y-2">
      <Label
        htmlFor={id}
        className={visuallyHiddenLabel ? "sr-only" : undefined}
      >
        {label}
      </Label>
      {multiline ? (
        <Textarea
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-h-28"
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          size={size}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          {...props}
        />
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
