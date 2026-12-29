import { Label } from "@/shared/ui/primitives/label";
import { Input } from "@/shared/ui/primitives/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/shared/ui/primitives/input-group";
import { Textarea } from "@/shared/ui/primitives/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover } from "radix-ui";
import { foldText } from "@/lib/foldText";
import { cn } from "@/shared/ui/cn";

export type Choice = { value: string; label: string; leading?: ReactNode; disabled?: boolean };

/** The words of the search box, for a page that is not in English or names things differently. */
export type ChoiceSearchText = {
  search: (label: string) => string;
  placeholder: string;
  noMatch: (typed: string) => string;
  /** Said under the search box once something is typed, e.g. "3 options". */
  count?: (shown: number) => string;
};

const defaultSearchText: ChoiceSearchText = {
  search: (label) => `Search ${label}`,
  placeholder: "Type to search",
  noMatch: (typed) => `No option matches “${typed}”.`,
};
type ChoiceOption = string | Choice;

/** A list this long is searched instead of scanned: the field opens with a search box above the options. */
export const SEARCHABLE_CHOICES_FROM = 8;

/** Naming and state a caller may put on the field itself, as it would on a select trigger. */
type TriggerAria = {
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean | "true" | "false";
};

const toChoice = (option: ChoiceOption): Choice =>
  typeof option === "string" ? { value: option, label: option } : option;

const choiceContent = (item: Choice) =>
  item.leading ? (
    <span className="flex min-w-0 items-center gap-2">
      {item.leading}
      <span className="truncate">{item.label}</span>
    </span>
  ) : (
    item.label
  );

/**
 * The long-list form of ChoiceField: the same labelled combobox, but it opens on a search box.
 * Typing narrows the options (accents and case ignored); the arrow keys move through them and
 * Enter chooses, without the focus leaving the search box. Escape closes and returns to the field.
 */
export function SearchableChoice({
  id,
  label,
  value,
  choices,
  onChange,
  disabled,
  placeholder,
  size,
  className,
  trigger,
  text = defaultSearchText,
  reading,
}: {
  id?: string;
  label: string;
  value: string;
  choices: Choice[];
  onChange: (value: string) => void;
  disabled: boolean;
  placeholder: string;
  size: "default" | "exam";
  className?: string;
  trigger?: TriggerAria;
  text?: ChoiceSearchText;
  /**
   * Student pages: the caller's own large field style on the search box, and large options
   * behind a thick border, to match a page built for magnification.
   */
  reading?: { field: string };
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const selected = choices.find((item) => item.value === value);
  const words = foldText(search.trim());
  const shown = words ? choices.filter((item) => foldText(item.label).includes(words)) : choices;

  useEffect(() => {
    if (!open) return;
    const node = list.current?.children[active];
    if (node instanceof HTMLElement) node.scrollIntoView?.({ block: "nearest" });
  }, [open, active, shown.length]);

  const toggle = (next: boolean) => {
    setOpen(next);
    setSearch("");
    setActive(Math.max(0, choices.findIndex((item) => item.value === value)));
  };
  const choose = (item: Choice) => {
    if (item.disabled) return;
    onChange(item.value);
    toggle(false);
  };

  const searchBox = {
    role: "combobox",
    "aria-expanded": true,
    "aria-autocomplete": "list",
    "aria-label": text.search(label),
    "aria-controls": listId,
    "aria-activedescendant": shown[active] ? `${listId}-${active}` : undefined,
    autoComplete: "off",
    placeholder: text.placeholder,
    value: search,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      setSearch(event.target.value);
      setActive(0);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!shown.length) return;
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((index) => (index + step + shown.length) % shown.length);
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (shown[active]) choose(shown[active]);
      }
    },
  } as const;

  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-haspopup="listbox"
          disabled={disabled}
          data-placeholder={selected ? undefined : ""}
          {...trigger}
          className={cn(
            "flex min-h-11 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-transparent py-2 pr-2 pl-2.5 text-left text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive data-placeholder:text-muted-foreground dark:bg-input/30",
            size === "exam" && "min-h-[calc(2.75rem*var(--text-scale))] bg-card text-base",
            className,
          )}
        >
          <span className="min-w-0 truncate">{selected ? choiceContent(selected) : placeholder}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          aria-label={`${label} options`}
          // An open dialog cancels wheel and touch scrolling outside itself, and this list is
          // drawn outside it. Keep those events from reaching the dialog so the list can scroll.
          onWheel={(event) => event.stopPropagation()}
          onTouchMove={(event) => event.stopPropagation()}
          className={cn(
            "z-50 w-(--radix-popover-trigger-width) min-w-64 rounded-md bg-popover p-2 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10",
            size === "exam" && "text-base",
            reading && "rounded-lg p-3 text-xl ring-2 ring-foreground",
          )}
        >
          {reading ? (
            <input type="text" className={reading.field} {...searchBox} />
          ) : (
            <InputGroup className="min-h-11">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput {...searchBox} />
            </InputGroup>
          )}
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-label={label}
            className="mt-2 max-h-[min(18rem,var(--radix-popover-content-available-height))] overflow-y-auto"
          >
            {shown.map((item, index) => (
              <li
                key={item.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={item.value === value}
                aria-disabled={item.disabled || undefined}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-2",
                  reading && "min-h-14 px-3",
                  index === active && "bg-accent text-accent-foreground",
                  item.disabled && "cursor-not-allowed text-muted-foreground",
                )}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") choose(item);
                }}
              >
                <span className="min-w-0">{choiceContent(item)}</span>
                {item.value === value ? <Check aria-hidden className="size-4 shrink-0" /> : null}
              </li>
            ))}
          </ul>
          {shown.length ? null : (
            <p role="status" className="px-2 py-3 text-muted-foreground">
              {text.noMatch(search.trim())}
            </p>
          )}
          {text.count && words && shown.length ? (
            <p role="status" className="px-2 pt-2 font-bold">
              {text.count(shown.length)}
            </p>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * One select for every list: a short list opens as a plain select, a long one
 * (SEARCHABLE_CHOICES_FROM options or more) opens on a search box. Unlike ChoiceField it draws
 * no label, so `label` only names the search box and the list; the caller labels the field
 * with `id` and a <label>, or with `aria-label`.
 */
export function ChoiceSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = "Select an option",
  size = "default",
  className,
  text,
  ...trigger
}: {
  id?: string;
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  size?: "default" | "exam";
  className?: string;
  text?: ChoiceSearchText;
} & TriggerAria) {
  const choices = options.map(toChoice);
  if (choices.length >= SEARCHABLE_CHOICES_FROM) {
    return (
      <SearchableChoice
        id={id}
        label={label}
        value={value}
        choices={choices}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        size={size}
        className={className}
        trigger={trigger}
        text={text}
      />
    );
  }
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} size={size} className={cn("min-h-11 w-full", className)} {...trigger}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {choices.map((item) => (
          <SelectItem key={item.value} value={item.value} disabled={item.disabled}>
            {choiceContent(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The red asterisk after the label of a field that must be filled in. It is drawn by
 * CSS and hidden from screen readers, which hear "required" from the field's
 * aria-required instead, so the field's name stays the label text alone.
 */
export function RequiredMark() {
  return (
    <span
      data-required-mark
      aria-hidden="true"
      className="-ml-1 font-bold text-destructive after:content-['*']"
    />
  );
}

/** The key to the asterisks, for a form that marks required fields. */
export function RequiredFieldsNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>
      Fields marked <span aria-hidden="true" className="font-bold text-destructive">*</span>
      <span className="sr-only">with an asterisk</span> are required.
    </p>
  );
}

export function ChoiceField({
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = "Select an option",
  visuallyHiddenLabel = false,
  size = "default",
  required = false,
}: {
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  visuallyHiddenLabel?: boolean;
  size?: "default" | "exam";
  /** Marks the label with a red asterisk and the field as aria-required. */
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label
        htmlFor={id}
        className={visuallyHiddenLabel ? "sr-only" : undefined}
      >
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      <ChoiceSelect
        id={id}
        aria-required={required || undefined}
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        size={size}
      />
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
  required = false,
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
  /** Marks the label with a red asterisk and the field as aria-required. */
  required?: boolean;
}) {
  const id = label.toLowerCase().replace(/\W+/g, "-");
  return (
    <div className="space-y-2">
      <Label
        htmlFor={id}
        className={visuallyHiddenLabel ? "sr-only" : undefined}
      >
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      {multiline ? (
        <Textarea
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-h-28"
          aria-required={required || undefined}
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
          aria-required={required || undefined}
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
