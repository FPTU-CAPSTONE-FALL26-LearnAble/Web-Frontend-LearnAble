import { useRef, type ComponentProps } from "react";
import { DialogContent as BaseDialogContent } from "@/shared/ui/primitives/dialog";
import { AlertDialogContent as BaseAlertDialogContent } from "@/shared/ui/primitives/alert-dialog";

export { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/primitives/dialog";
export { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/shared/ui/primitives/alert-dialog";

/** State-opened academic dialogs have no Radix Trigger to restore focus to. */
function useReturnFocus() {
  const origin = useRef<HTMLElement | null>(null);
  return {
    capture() {
      const active = document.activeElement;
      origin.current = active instanceof HTMLElement && active !== document.body ? active : null;
    },
    restore(event: Event) {
      if (event.defaultPrevented) return;
      const target = origin.current;
      if (target?.isConnected && !target.matches(":disabled") && !target.closest("[inert]")) {
        target.focus();
        if (document.activeElement === target) event.preventDefault();
      } else {
        // A successful delete may remove its opener. Keep the reader in page context.
        const heading = document.querySelector<HTMLElement>(".lecturer-shell h1, .examiner-shell h1, main h1");
        if (heading && !heading.closest("[inert]")) {
          heading.tabIndex = -1;
          heading.focus();
          if (document.activeElement === heading) event.preventDefault();
        }
      }
    },
  };
}

export function DialogContent({ initialFocus = "title", onOpenAutoFocus, onCloseAutoFocus, ...props }: ComponentProps<typeof BaseDialogContent> & { initialFocus?: "title" | "control" }) {
  const focus = useReturnFocus();
  return <BaseDialogContent {...props}
    onOpenAutoFocus={event => {
      focus.capture();
      onOpenAutoFocus?.(event);
      if (initialFocus === "control" || event.defaultPrevented || !(event.target instanceof HTMLElement)) return;
      const title = event.target.querySelector<HTMLElement>('[data-slot="dialog-title"]');
      if (title) {
        title.tabIndex = -1;
        title.focus();
        if (document.activeElement === title) event.preventDefault();
      }
    }}
    onCloseAutoFocus={event => { onCloseAutoFocus?.(event); focus.restore(event); }}
  />;
}

export function AlertDialogContent({ onOpenAutoFocus, onCloseAutoFocus, ...props }: ComponentProps<typeof BaseAlertDialogContent>) {
  const focus = useReturnFocus();
  return <BaseAlertDialogContent {...props}
    onOpenAutoFocus={event => { focus.capture(); onOpenAutoFocus?.(event); }}
    onCloseAutoFocus={event => { onCloseAutoFocus?.(event); focus.restore(event); }}
  />;
}
