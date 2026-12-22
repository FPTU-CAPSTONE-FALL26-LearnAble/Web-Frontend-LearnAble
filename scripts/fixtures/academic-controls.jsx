// Browser-only fixture, outside the application/router. No API or account data.
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Button } from "../../src/shared/ui/primitives/button";
import { Input } from "../../src/shared/ui/primitives/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../src/shared/ui/primitives/select";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "../../src/features/shared/AcademicDialog";
import "../../src/styles/index.css";
import "../../src/features/lecturer/shell/lecturer-theme.css";
import "../../src/features/examiner/components/examiner-theme.css";
import "../../src/features/lecturer/questions/components/lecturer-studio.css";

const role = new URLSearchParams(location.search).get("role") ?? "lecturer";
function Fixture() {
  const [open, setOpen] = useState(true);
  return (
  <div className={`${role}-shell`} style={{ padding: 24 }}>
    <h1>Control sizing · {role}</h1>
    <main className="question-studio">
      <div className="flex flex-wrap items-start gap-2 py-4">
        <Button data-testid="default">Create question</Button>
        <Button data-testid="compact" size="exam-compact">Search</Button>
        <Button data-testid="exam" size="exam">Export Excel</Button>
        <Button data-testid="xl" size="xl">Save changes</Button>
        <Button data-testid="icon" size="icon" aria-label="More actions">+</Button>
        <Button data-testid="link" size="xl" asChild><a href="#details">Details</a></Button>
        <button data-testid="native-button" className="inline-flex min-h-14 items-center border px-5 py-4 text-base">Import students</button>
        <Button data-testid="tile" size="tile">Question 1<br />Answered</Button>
        <button data-testid="seat" className="h-40 border p-5">Seat A1</button>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Input data-testid="input" aria-label="Search questions" />
        <Input data-testid="exam-input" size="exam" aria-label="Exam title" />
        <Select defaultValue="all"><SelectTrigger data-testid="select" aria-label="Subject"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All subjects</SelectItem></SelectContent></Select>
        <input data-testid="native-input" type="date" aria-label="Exam date" />
        <select data-testid="native-select" aria-label="Review status"><option>All statuses</option></select>
        <input data-testid="checkbox" type="checkbox" aria-label="Include student" />
        <textarea data-testid="textarea" aria-label="Instructions" rows={4} />
      </div>
    </main>
    <Button data-testid="portal-opener" onClick={() => setOpen(true)}>Open portal controls</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent aria-describedby={undefined}><DialogTitle>Portal controls</DialogTitle><Input data-testid="portal-input" aria-label="Name" /><Button data-testid="portal-button" size="exam">Confirm</Button><DialogClose asChild><Button data-testid="portal-close" size="icon-sm" aria-label="Dismiss dialog">×</Button></DialogClose></DialogContent></Dialog>
  </div>
  );
}
createRoot(document.getElementById("root")).render(<Fixture />);
