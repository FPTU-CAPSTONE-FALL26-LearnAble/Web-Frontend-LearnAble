import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { ExamJourneyDemoRoute } from "./ExamJourneyDemoRoute";

afterEach(cleanup);
// jsdom lacks browser layout and blob URLs used by the real editor/diagram view.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
beforeEach(()=>{URL.createObjectURL=vi.fn(()=>"blob:demo-diagram");URL.revokeObjectURL=vi.fn();});
function view(lang="en") { return render(<MemoryRouter initialEntries={[`/demo/exam-journey?lang=${lang}`]}><ExamJourneyDemoRoute /></MemoryRouter>); }
describe("complete offline exam demo",()=>{
  it("loads examples into the visible editors and keeps all three answers through submission",async()=>{
    const user=userEvent.setup();const {container}=view();
    await user.click(screen.getByRole("button",{name:"Start question 1"}));
    await user.click(screen.getByRole("radio",{name:/^Stack$/}));
    await user.click(screen.getByRole("button",{name:"Next"}));
    await user.click(screen.getByRole("button",{name:"Use example answer"}));
    await waitFor(()=>expect(container.querySelector(".cm-content")).toHaveTextContent("sum += value"));
    await user.click(screen.getByRole("button",{name:/^Question 3/}));
    await user.click(screen.getByRole("button",{name:"Use example answer"}));
    await waitFor(()=>expect(container.querySelector(".cm-content")).toHaveTextContent("Student -> ExamApp"));
    await user.click(screen.getByRole("button",{name:"Review and submit"}));
    await user.click(screen.getAllByRole("button",{name:"Finish & submit"})[0]);
    expect(within(screen.getByRole("dialog")).getByText(/3 of 3 questions answered/)).toBeInTheDocument();
    await user.click(screen.getByRole("button",{name:"Confirm submission"}));
    expect(await screen.findByRole("heading",{name:"Exam submitted"})).toBeInTheDocument();
    expect(screen.getByText(/sum \+= value/)).toBeInTheDocument();
    expect(screen.getByText(/Student -> ExamApp/)).toBeInTheDocument();
  },20000);
  it("warns about empty answers, cancels safely, submits a local receipt and resets",async()=>{
    const user=userEvent.setup();view();
    expect(screen.getByText(/This exam has 3 questions/)).toHaveTextContent("PlantUML");
    await user.click(screen.getByRole("button",{name:"Start question 1"}));
    await user.click(screen.getByRole("radio",{name:/^Stack$/}));
    await user.click(screen.getByRole("button",{name:"Review and submit"}));
    await user.click(screen.getAllByRole("button",{name:"Finish & submit"})[0]);
    let dialog=screen.getByRole("dialog");
    expect(within(dialog).getByText(/1 of 3 questions answered/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button",{name:"Keep reviewing"}));
    expect(screen.queryByRole("heading",{name:"Exam submitted"})).not.toBeInTheDocument();
    await user.click(screen.getAllByRole("button",{name:"Finish & submit"})[0]);
    dialog=screen.getByRole("dialog");await user.click(within(dialog).getByRole("button",{name:"Confirm submission"}));
    expect(await screen.findByRole("heading",{name:"Exam submitted"})).toBeInTheDocument();
    expect(screen.getByText("Stack")).toBeInTheDocument();
    expect(screen.getAllByText("Not answered")).toHaveLength(2);
    await user.click(screen.getByRole("button",{name:"Try again"}));
    expect(screen.getByText(/0 of 3 questions answered/)).toBeInTheDocument();
    expect(screen.queryByRole("heading",{name:"Exam submitted"})).not.toBeInTheDocument();
  });
  it("exposes the actual Options settings extension and a fully Vietnamese interface",async()=>{
    const user=userEvent.setup();view("vi");
    expect(screen.getByRole("heading",{level:1})).toHaveTextContent("Demo thi trên LearnAble desktop");
    await user.click(screen.getByRole("button",{name:/Mở.*chọn/}));
    const setting=screen.getByRole("switch",{name:/Tự đọc câu hỏi khi mở/});
    expect(setting).not.toBeChecked();await user.click(setting);expect(setting).toBeChecked();
    expect(screen.getByRole("button",{name:"Độ tương phản"})).toBeInTheDocument();
    expect(screen.getByRole("button",{name:"Cỡ chữ"})).toBeInTheDocument();
  });
});
