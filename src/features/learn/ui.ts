/** A text field or select, large enough to read and to hit (the 44 px target and more). */
export const FIELD =
  "min-h-14 w-full rounded-lg border-2 border-foreground bg-background px-4 py-2 text-xl text-foreground focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** The text of a page: large, with room between lines. The Accessibility menu scales it further. */
export const READING = "text-xl leading-relaxed md:text-2xl md:leading-relaxed";

/** A control of the reader: a wide target with a thick border, so it is easy to find when magnified. */
export const CONTROL =
  "inline-flex min-h-14 min-w-14 items-center justify-center gap-3 rounded-lg border-4 border-foreground bg-background px-5 text-xl font-extrabold text-foreground hover:bg-foreground hover:text-background focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring aria-disabled:border-border aria-disabled:text-muted-foreground aria-disabled:hover:bg-background aria-disabled:hover:text-muted-foreground";

export const PANEL = "flex flex-col gap-4 rounded-lg border-4 border-foreground bg-card p-5";
