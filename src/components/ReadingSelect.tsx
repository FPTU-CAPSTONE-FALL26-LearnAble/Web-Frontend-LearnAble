import { SEARCHABLE_CHOICES_FROM, SearchableChoice } from "@/components/workbench/Fields";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

/**
 * The select of a student page. A short list stays the browser's own select, which a screen
 * reader handles best. A long one (SEARCHABLE_CHOICES_FROM options or more) opens on a search
 * box instead, so a student types a few letters rather than stepping through every option;
 * the arrow keys still walk the list and each option is read out as it becomes the active one.
 */
export function ReadingSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
  fieldClassName,
  "aria-describedby": describedBy,
}: {
  id: string;
  /** Names the search box and the list; the visible <label htmlFor={id}> names the field. */
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** The page's own large field style, used for the field and for the search box. */
  fieldClassName: string;
  "aria-describedby"?: string;
}) {
  if (options.length < SEARCHABLE_CHOICES_FROM) {
    return (
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClassName}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  return (
    <SearchableChoice
      id={id}
      label={label}
      value={value}
      choices={options}
      onChange={onChange}
      disabled={disabled}
      placeholder=""
      size="default"
      className={cn(fieldClassName, "gap-3 text-left font-normal")}
      trigger={{ "aria-describedby": describedBy }}
      text={vi.common.choice}
      reading={{ field: fieldClassName }}
    />
  );
}
