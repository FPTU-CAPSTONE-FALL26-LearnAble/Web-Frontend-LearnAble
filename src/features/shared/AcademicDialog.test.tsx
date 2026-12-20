import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose, AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from "./AcademicDialog";

afterEach(cleanup);

function Example({ confirmation = false }: { confirmation?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Open review</button>{confirmation
    ? <AlertDialog open={open} onOpenChange={setOpen}><AlertDialogContent><AlertDialogTitle>Delete draft?</AlertDialogTitle><AlertDialogDescription>Review this action.</AlertDialogDescription><AlertDialogCancel>Keep draft</AlertDialogCancel></AlertDialogContent></AlertDialog>
    : <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Student answers</DialogTitle><DialogDescription>Review the submitted work.</DialogDescription><label>Feedback<input /></label><DialogClose>Done</DialogClose></DialogContent></Dialog>}</>;
}

it("announces the dialog heading first, keeps keyboard focus inside, and returns to a state-only opener", async () => {
  const user = userEvent.setup();
  render(<Example />);
  const opener = screen.getByRole("button", { name: "Open review" });
  await user.click(opener);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Student answers" })).toHaveFocus());
  await user.tab();
  expect(screen.getByRole("textbox", { name: "Feedback" })).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(opener).toHaveFocus());
  await user.click(opener);
  await user.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(opener).toHaveFocus());
});

it("retains the safe initial action in a confirmation and returns focus on cancel", async () => {
  const user = userEvent.setup();
  render(<Example confirmation />);
  const opener = screen.getByRole("button", { name: "Open review" });
  await user.click(opener);
  await waitFor(() => expect(screen.getByRole("button", { name: "Keep draft" })).toHaveFocus());
  await user.click(screen.getByRole("button", { name: "Keep draft" }));
  await waitFor(() => expect(opener).toHaveFocus());
});

it("returns to the page heading if a successful action removed its opener", async () => {
  function RemovedOpener() {
    const [open, setOpen] = useState(false);
    const [removed, setRemoved] = useState(false);
    return <main><h1>Exam papers</h1>{!removed && <button onClick={() => setOpen(true)}>Review draft</button>}<Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Draft review</DialogTitle><DialogDescription>Review this draft.</DialogDescription><button onClick={() => { setRemoved(true); setOpen(false); }}>Finish review</button></DialogContent></Dialog></main>;
  }
  const user = userEvent.setup();
  render(<RemovedOpener />);
  await user.click(screen.getByRole("button", { name: "Review draft" }));
  await user.click(screen.getByRole("button", { name: "Finish review" }));
  await waitFor(() => expect(screen.getByRole("heading", { name: "Exam papers" })).toHaveFocus());
});
