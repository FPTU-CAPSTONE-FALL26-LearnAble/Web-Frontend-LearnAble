import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { AnswerOperation } from "@/api/assessmentAttempt";
import {
  PracticeFlowError,
  type SelfPacedPracticeGateway,
} from "@/features/practice/selfPaced/contract";
import { createDemoGateway } from "@/features/practice/selfPaced/demoGateway";
import { SelfPacedCatalog } from "@/features/practice/selfPaced/SelfPacedCatalog";
import { SelfPacedPracticeProvider } from "@/features/practice/selfPaced/scope";
import { LiveRegion } from "@/shared/a11y/LiveRegion";
import { PracticeHistoryRoute, PracticePaperRoute } from "./PracticePaperRoutes";
import { SelfPacedAttemptRoute } from "./SelfPacedAttemptRoute";
import { SelfPacedResultRoute } from "./SelfPacedResultRoute";

/**
 * The self-paced screens against the in-memory gateway, which follows the
 * Backend's rules. They fix the frontend's behaviour: one attempt per click,
 * attempts kept apart, states told apart. The calls to the real endpoints are
 * tested in `selfPaced/serverGateway.test.ts`.
 */

const OOP = "demo-pro192-oop";
const ESSAY = "demo-pro192-inheritance";
const HIDDEN = "demo-mad101-sets";

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function renderAt(
  path: string,
  {
    gateway,
    studentId = "student-a",
    client = newClient(),
  }: { gateway: SelfPacedPracticeGateway | null; studentId?: string; client?: QueryClient },
) {
  const router = createMemoryRouter(
    [
      { path: "/practice", element: <SelfPacedCatalog /> },
      { path: "/practice/papers/:practiceId", element: <PracticePaperRoute /> },
      { path: "/practice/papers/:practiceId/history", element: <PracticeHistoryRoute /> },
      { path: "/practice/attempts/:attemptId", element: <SelfPacedAttemptRoute /> },
      { path: "/practice/attempts/:attemptId/result", element: <SelfPacedResultRoute /> },
    ],
    { initialEntries: [path] },
  );
  const view = render(
    <QueryClientProvider client={client}>
      <SelfPacedPracticeProvider studentId={studentId} gateway={gateway}>
        <RouterProvider router={router} />
        <LiveRegion />
      </SelfPacedPracticeProvider>
    </QueryClientProvider>,
  );
  return { router, client, ...view };
}

const pick = (questionId: string, optionId: string): AnswerOperation => ({
  operationId: crypto.randomUUID(),
  attemptQuestionId: questionId,
  baseRevision: 0,
  revision: 1,
  answer: { kind: "Single", selectedOptionIds: [optionId] },
});

/** A submitted attempt, made through the gateway as the server would hold it. */
async function submitted(gateway: SelfPacedPracticeGateway, practiceId: string, answers: AnswerOperation[] = []) {
  const { attemptId } = await gateway.startAttempt(practiceId, crypto.randomUUID());
  await gateway.submitAttempt(attemptId, crypto.randomUUID(), answers);
  return attemptId;
}

const paperCard = async (name: RegExp) =>
  within(await screen.findByRole("list", { name: "Practice papers" })).getByRole("article", { name });

describe("self-paced practice", () => {
  beforeEach(() => sessionStorage.clear());

  describe("catalogue", () => {
    it("does not say there are no papers while the list is loading", async () => {
      const gateway = createDemoGateway();
      let release: () => void = () => {};
      const listPapers = gateway.listPapers.bind(gateway);
      gateway.listPapers = (filters) => new Promise((resolve) => (release = () => resolve(listPapers(filters))));
      renderAt("/practice", { gateway });

      expect(await screen.findByText("Loading practice papers…")).toBeInTheDocument();
      expect(screen.queryByText(/There are no practice papers/)).not.toBeInTheDocument();
      release();
      expect(await paperCard(/Object-oriented basics/)).toBeInTheDocument();
      expect(screen.getByText("Demo data.", { exact: false })).toBeInTheDocument();
    });

    it("shows each paper's facts and no open/closed window", async () => {
      renderAt("/practice", { gateway: createDemoGateway() });
      const card = await paperCard(/Object-oriented basics/);
      expect(within(card).getByText("PRO192")).toBeInTheDocument();
      expect(within(card).getByText("3 questions")).toBeInTheDocument();
      expect(within(card).getByText("4 marks")).toBeInTheDocument();
      expect(within(card).getByText("No time limit")).toBeInTheDocument();
      expect(await within(card).findByText("Not attempted yet")).toBeInTheDocument();
      // One stop per paper: the card opens the paper, where its actions are.
      expect(within(card).getAllByRole("link")).toHaveLength(1);
      expect(within(card).getByRole("link", { name: /Object-oriented basics/ })).toHaveAttribute("href", `/practice/papers/${OOP}`);
      expect(within(card).queryByRole("button")).not.toBeInTheDocument();
      expect(screen.queryByText(/Not open yet|Closed|Open now/)).not.toBeInTheDocument();
    });

    it("searches by name or subject code, filters by subject and pages", async () => {
      renderAt("/practice", { gateway: createDemoGateway() });
      await paperCard(/Object-oriented basics/);
      expect(screen.getByText("8 papers found")).toBeInTheDocument();
      expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Next page" }));
      expect(await paperCard(/Requirements basics/)).toBeInTheDocument();
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

      // A new search goes back to the first page.
      await userEvent.type(screen.getByRole("searchbox", { name: "Search by paper name or subject code" }), "mad101");
      expect(await screen.findByText("2 papers found", {}, { timeout: 3000 })).toBeInTheDocument();
      expect(await paperCard(/Sets and relations/)).toBeInTheDocument();
      expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();

      await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Subject" }), "CSD201");
      expect(await screen.findByText("No practice paper matches your search. Change the search or the subject.")).toBeInTheDocument();
    });

    it("offers Continue for an attempt in progress and Try again after a submitted one", async () => {
      const gateway = createDemoGateway();
      const { attemptId } = await gateway.startAttempt(OOP, "start-1");
      await submitted(gateway, ESSAY);
      const view = renderAt("/practice", { gateway });

      const active = await paperCard(/Object-oriented basics/);
      expect(within(active).getByText("Attempt in progress")).toBeInTheDocument();
      const done = await paperCard(/Inheritance and interfaces/);
      expect(await within(done).findByText("1 attempt submitted")).toBeInTheDocument();
      view.unmount();

      renderAt(`/practice/papers/${OOP}`, { gateway });
      expect(await screen.findByRole("link", { name: /Continue/ })).toHaveAttribute("href", `/practice/attempts/${attemptId}`);
      expect(screen.queryByRole("button", { name: /Start|Try again/ })).not.toBeInTheDocument();
    });

    it("offers Try again and History on the page of a paper already attempted", async () => {
      const gateway = createDemoGateway();
      await submitted(gateway, ESSAY);
      renderAt(`/practice/papers/${ESSAY}`, { gateway });
      expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("href", `/practice/papers/${ESSAY}/history`);
    });

    it("explains a failed load and loads again on Try again", async () => {
      const gateway = createDemoGateway();
      const listPapers = gateway.listPapers.bind(gateway);
      let fail = true;
      gateway.listPapers = (filters) => (fail ? Promise.reject(new Error("network")) : listPapers(filters));
      renderAt("/practice", { gateway });
      const alert = await screen.findByRole("alert");
      expect(within(alert).getByText("The practice papers could not be loaded.")).toBeInTheDocument();
      expect(screen.queryByText(/There are no practice papers/)).not.toBeInTheDocument();
      fail = false;
      await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
      expect(await paperCard(/Object-oriented basics/)).toBeInTheDocument();
    });
  });

  describe("starting an attempt", () => {
    it("creates one attempt for a double click and opens the id the server returned", async () => {
      const gateway = createDemoGateway();
      const start = vi.spyOn(gateway, "startAttempt");
      const { router } = renderAt(`/practice/papers/${OOP}`, { gateway });
      const button = await screen.findByRole("button", { name: "Start" });
      await userEvent.dblClick(button);

      await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/practice\/attempts\//));
      expect(start).toHaveBeenCalledTimes(1);
      const attempts = await gateway.listAttempts(OOP, 1);
      expect(attempts.totalItems).toBe(1);
      expect(router.state.location.pathname).toBe(`/practice/attempts/${attempts.items[0].attemptId}`);
    });

    it("retries a start that never reached the server with the same operation id", async () => {
      const gateway = createDemoGateway();
      const startAttempt = gateway.startAttempt.bind(gateway);
      const keys: string[] = [];
      gateway.startAttempt = async (practiceId, operationId) => {
        keys.push(operationId);
        if (keys.length === 1) throw new Error("network");
        return startAttempt(practiceId, operationId);
      };
      const { router } = renderAt(`/practice/papers/${OOP}`, { gateway });
      await userEvent.click(await screen.findByRole("button", { name: "Start" }));
      expect(await screen.findByText(/The attempt could not be opened\. Choose the button again/)).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Start" }));
      await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/practice\/attempts\//));
      expect(keys).toHaveLength(2);
      expect(keys[1]).toBe(keys[0]);
      expect((await gateway.listAttempts(OOP, 1)).totalItems).toBe(1);
    });

    it("offers the attempt the server did create when only its answer was lost, instead of a second one", async () => {
      const gateway = createDemoGateway();
      const startAttempt = gateway.startAttempt.bind(gateway);
      gateway.startAttempt = async (practiceId, operationId) => {
        await startAttempt(practiceId, operationId);
        throw new Error("network");
      };
      const { router } = renderAt(`/practice/papers/${OOP}`, { gateway });
      await userEvent.click(await screen.findByRole("button", { name: "Start" }));

      const created = (await gateway.listAttempts(OOP, 1)).items;
      expect(created).toHaveLength(1);
      expect(await screen.findByRole("link", { name: "Continue" })).toHaveAttribute(
        "href",
        `/practice/attempts/${created[0].attemptId}`,
      );
      expect(screen.queryByRole("button", { name: /Start|Try again/ })).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe(`/practice/papers/${OOP}`);
    });

    it("offers the attempt in progress when the server refuses a new one, without replacing it", async () => {
      const gateway = createDemoGateway();
      const { router } = renderAt(`/practice/papers/${OOP}`, { gateway });
      await screen.findByRole("button", { name: "Start" });
      // Meanwhile the student starts the paper in another tab.
      const { attemptId } = await gateway.startAttempt(OOP, "other-tab");

      await userEvent.click(screen.getByRole("button", { name: "Start" }));
      expect(await screen.findByText(/You already have an attempt in progress/)).toBeInTheDocument();
      expect(await screen.findByRole("link", { name: "Continue" })).toHaveAttribute("href", `/practice/attempts/${attemptId}`);
      expect(router.state.location.pathname).toBe(`/practice/papers/${OOP}`);
      expect((await gateway.listAttempts(OOP, 1)).totalItems).toBe(1);
    });

    it("never starts an attempt by opening or reloading an attempt address", async () => {
      const gateway = createDemoGateway();
      const { attemptId } = await gateway.startAttempt(OOP, "start-1");
      const start = vi.spyOn(gateway, "startAttempt");
      const first = renderAt(`/practice/attempts/${attemptId}`, { gateway });
      await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 });
      first.unmount();
      renderAt(`/practice/attempts/${attemptId}`, { gateway });
      await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 });

      expect(start).not.toHaveBeenCalled();
      expect((await gateway.listAttempts(OOP, 1)).totalItems).toBe(1);
    });
  });

  describe("attempts are kept apart", () => {
    it("submits attempt 1, creates attempt 2 with Try again, and still opens attempt 1's own result", async () => {
      const gateway = createDemoGateway();
      const save = vi.spyOn(gateway, "saveAnswer");
      const { router } = renderAt(`/practice/papers/${OOP}`, { gateway });
      await userEvent.click(await screen.findByRole("button", { name: "Start" }));

      // Attempt 1: answer the first question correctly and submit.
      await userEvent.click(await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 }));
      await userEvent.click(await screen.findByRole("radio", { name: /new/ }));
      expect(await screen.findByText("Saved", {}, { timeout: 3000 })).toBeInTheDocument();
      const first = router.state.location.pathname.split("/").pop()!;
      expect(save).toHaveBeenCalledWith(first, expect.objectContaining({ attemptQuestionId: "oop-1" }));
      // An untimed attempt has no countdown.
      expect(screen.queryByText(/ left$/)).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Open options" }));
      await userEvent.click(await screen.findByRole("button", { name: /Go to submission page/ }));
      const dialog = await screen.findByRole("dialog", { name: "Submit this practice attempt?" });
      await userEvent.click(within(dialog).getByRole("button", { name: "Submit attempt" }));

      await waitFor(() => expect(router.state.location.pathname).toBe(`/practice/attempts/${first}/result`), {
        timeout: 3000,
      });
      expect(await screen.findByRole("heading", { level: 1, name: "Result of attempt 1" })).toBeInTheDocument();
      expect(await screen.findByText("1 of 4 points")).toBeInTheDocument();

      // Try again makes a new attempt with its own id and no answers.
      await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
      await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/practice\/attempts\/[^/]+$/));
      const second = router.state.location.pathname.split("/").pop()!;
      expect(second).not.toBe(first);
      await userEvent.click(await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 }));
      expect(await screen.findByRole("radio", { name: /new/ })).not.toBeChecked();
      await gateway.submitAttempt(second, "submit-2", [pick("oop-1", "oop-1-o2")]);

      // Attempt 1 is unchanged: its own score and its own chosen answer.
      await router.navigate(`/practice/attempts/${first}/result`);
      expect(await screen.findByRole("heading", { level: 1, name: "Result of attempt 1" })).toBeInTheDocument();
      expect(await screen.findByText("1 of 4 points")).toBeInTheDocument();
      const review = screen.getByRole("list", { name: "Question review" });
      const question = within(review).getByRole("article", { name: /Question 1/ });
      expect(within(within(question).getByText("new").closest("li")!).getByText("Your choice")).toBeInTheDocument();

      await router.navigate(`/practice/attempts/${second}/result`);
      expect(await screen.findByRole("heading", { level: 1, name: "Result of attempt 2" })).toBeInTheDocument();
      expect(await screen.findByText("0 of 4 points")).toBeInTheDocument();
    }, 20_000);

    it("lists every attempt with its state and a link to that attempt, not to the latest", async () => {
      const gateway = createDemoGateway();
      const first = await submitted(gateway, OOP, [pick("oop-1", "oop-1-o1")]);
      const second = await submitted(gateway, OOP);
      const { attemptId: third } = await gateway.startAttempt(OOP, "start-3");
      renderAt(`/practice/papers/${OOP}/history`, { gateway });

      const rows = within(await screen.findByRole("list", { name: "Attempts" })).getAllByRole("article");
      expect(rows.map((row) => within(row).getByRole("heading").textContent)).toEqual([
        "Attempt 3",
        "Attempt 2",
        "Attempt 1",
      ]);
      expect(within(rows[0]).getByText("In progress")).toBeInTheDocument();
      expect(within(rows[0]).getByRole("link", { name: "Continue attempt 3" })).toHaveAttribute("href", `/practice/attempts/${third}`);
      expect(within(rows[1]).getByText("0 of 4 points · 0 out of 10")).toBeInTheDocument();
      expect(within(rows[1]).getByRole("link", { name: "View result of attempt 2" })).toHaveAttribute("href", `/practice/attempts/${second}/result`);
      expect(within(rows[2]).getByText("1 of 4 points · 2.5 out of 10")).toBeInTheDocument();
      expect(within(rows[2]).getByRole("link", { name: "View result of attempt 1" })).toHaveAttribute("href", `/practice/attempts/${first}/result`);
      // No "best" or "official" score is singled out.
      expect(screen.queryByText(/best|highest|official/i)).not.toBeInTheDocument();
    });

    it("says so when the paper has no attempts, and tells a missing paper from a failed load", async () => {
      const gateway = createDemoGateway();
      const view = renderAt(`/practice/papers/${OOP}/history`, { gateway });
      expect(await screen.findByText("You have not attempted this paper yet.")).toBeInTheDocument();
      view.unmount();

      renderAt("/practice/papers/no-such-paper", { gateway });
      const alert = await screen.findByRole("alert");
      expect(within(alert).getByText("This practice paper does not exist, or is no longer published.")).toBeInTheDocument();
      expect(within(alert).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    });

    it("stops writing when the attempt was submitted in another tab", async () => {
      const gateway = createDemoGateway();
      const { attemptId } = await gateway.startAttempt(OOP, "start-1");
      renderAt(`/practice/attempts/${attemptId}`, { gateway });
      await userEvent.click(await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 }));
      await gateway.submitAttempt(attemptId, "other-tab", []);
      const next = await gateway.startAttempt(OOP, "start-2");

      await userEvent.click(await screen.findByRole("radio", { name: /new/ }));
      expect(await screen.findByText(/This attempt has already been submitted, perhaps in another tab/, {}, { timeout: 3000 })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "View result" })).toHaveAttribute("href", `/practice/attempts/${attemptId}/result`);
      // The stale tab wrote nothing into the new attempt.
      expect((await gateway.getAttempt(next.attemptId)).answers).toEqual([]);
    });

    it("restores an unsaved answer after reopening the same attempt and safely retries it", async () => {
      const gateway = createDemoGateway();
      const { attemptId } = await gateway.startAttempt(OOP, "start-recovery");
      const originalSave = gateway.saveAnswer.bind(gateway);
      let offline = true;
      const save = vi.spyOn(gateway, "saveAnswer").mockImplementation(async (id, op) => {
        if (offline) throw new TypeError("network unavailable");
        return originalSave(id, op);
      });
      const first = renderAt(`/practice/attempts/${attemptId}`, { gateway });
      await userEvent.click(await screen.findByRole("button", { name: /Question 1/ }));
      await userEvent.click(await screen.findByRole("radio", { name: /new/ }));
      expect(await screen.findByText(/Unsaved answers are kept in this tab/)).toBeInTheDocument();
      const operation = save.mock.calls[0][1];
      first.unmount();
      renderAt(`/practice/attempts/${attemptId}`, { gateway });
      expect(await screen.findByRole("radio", { name: /new/ })).toBeChecked();
      await screen.findByRole("button", { name: "Retry saving answers" });
      offline = false;
      await userEvent.click(screen.getByRole("button", { name: "Retry saving answers" }));
      await waitFor(() => expect(save.mock.calls.at(-1)?.[1]).toEqual(operation));
      await waitFor(async () => expect((await gateway.getAttempt(attemptId)).answers[0]?.answer.selectedOptionIds).toEqual(["oop-1-o1"]));
      await waitFor(() => expect(screen.queryByText(/Unsaved answers are kept/)).not.toBeInTheDocument());
    });

    it("shows a countdown only for an attempt the server gave a deadline", async () => {
      const gateway = createDemoGateway();
      const { attemptId } = await gateway.startAttempt(HIDDEN, "start-1");
      renderAt(`/practice/attempts/${attemptId}`, { gateway });
      expect((await screen.findAllByText(/^1[45]:\d\d left$/, {}, { timeout: 3000 })).length).toBeGreaterThan(0);
    });
  });

  describe("result states", () => {
    it("says an attempt waiting for the lecturer is not a score of 0", async () => {
      const gateway = createDemoGateway();
      const attemptId = await submitted(gateway, ESSAY);
      renderAt(`/practice/attempts/${attemptId}/result`, { gateway });
      expect(await screen.findByText(/Waiting for your lecturer to grade the written answers\. There is no score yet; this is not a score of 0\./)).toBeInTheDocument();
      // No total out of the paper's 5 marks and no pass or fail.
      expect(screen.queryByText(/of 5 points/)).not.toBeInTheDocument();
      expect(screen.queryByText(/out of 10/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Not passed|Passed/)).not.toBeInTheDocument();
      // Waiting is a status, not an error, and no review is drawn before grading ends.
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "Question review" })).not.toBeInTheDocument();
    });

    it("shows the score without any correct answer when the review is withheld", async () => {
      const gateway = createDemoGateway();
      const attemptId = await submitted(gateway, HIDDEN, [pick("set-1", "set-1-o3")]);
      renderAt(`/practice/attempts/${attemptId}/result`, { gateway });
      expect(await screen.findByText("1 of 2 points")).toBeInTheDocument();
      expect(screen.getByText("The question-by-question review is not shown for this paper.")).toBeInTheDocument();
      expect(screen.queryByText("Correct answer")).not.toBeInTheDocument();
      expect(screen.queryByText("How many subsets does a set with 3 elements have?")).not.toBeInTheDocument();
    });

    it("tells apart no attempt, no permission and a failed load", async () => {
      const gateway = createDemoGateway();
      const missing = renderAt("/practice/attempts/no-such-attempt/result", { gateway });
      expect(await screen.findByText("This attempt does not exist, or it is not yours, so there is no result to show.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
      missing.unmount();

      gateway.getResult = () => Promise.reject(new PracticeFlowError("forbidden"));
      const forbidden = renderAt("/practice/attempts/someone-elses/result", { gateway });
      expect(await screen.findByText("You do not have permission to see this attempt.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
      forbidden.unmount();

      gateway.getResult = () => Promise.reject(new Error("network"));
      renderAt("/practice/attempts/any/result", { gateway });
      expect(await screen.findByText("The result could not be loaded. This is a loading problem, not your score.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    });

    it("sends an attempt still in progress back to the player instead of showing a result", async () => {
      const gateway = createDemoGateway();
      const { attemptId } = await gateway.startAttempt(OOP, "start-1");
      renderAt(`/practice/attempts/${attemptId}/result`, { gateway });
      expect(await screen.findByText("This attempt has not been submitted yet, so it has no result.")).toBeInTheDocument();
      expect(screen.getAllByRole("link", { name: "Continue" })[0]).toHaveAttribute("href", `/practice/attempts/${attemptId}`);
    });
  });

  describe("without a mouse", () => {
    it("opens the paper with its number, and reaches the search box with /", async () => {
      const { router } = renderAt("/practice", { gateway: createDemoGateway() });
      await paperCard(/Object-oriented basics/);
      await userEvent.keyboard("/");
      const search = screen.getByRole("searchbox", { name: "Search by paper name or subject code" });
      expect(search).toHaveFocus();
      // A digit typed into the search box is text, not a choice.
      await userEvent.keyboard("2");
      expect(search).toHaveValue("2");
      expect(router.state.location.pathname).toBe("/practice");
      await userEvent.clear(search);
      search.blur();

      await userEvent.keyboard("2");
      await waitFor(() => expect(router.state.location.pathname).toBe(`/practice/papers/${ESSAY}`));
    });

    it("turns the page with N and P and puts focus on the first paper of the new page", async () => {
      renderAt("/practice", { gateway: createDemoGateway() });
      await paperCard(/Object-oriented basics/);
      await userEvent.keyboard("n");
      expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
      await paperCard(/Requirements basics/);
      await waitFor(() =>
        expect(within(screen.getByRole("list", { name: "Practice papers" })).getAllByRole("link")[0]).toHaveFocus(),
      );
      await userEvent.keyboard("n"); // the last page: nothing happens
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
      await userEvent.keyboard("p");
      expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    });

    it("numbers the actions of a paper in a fixed order and goes back with Backspace", async () => {
      const gateway = createDemoGateway();
      await submitted(gateway, OOP);
      const { router } = renderAt(`/practice/papers/${OOP}`, { gateway });
      const actions = within(await screen.findByRole("region", { name: "What you can do" }));
      expect(await actions.findByRole("button", { name: "Try again" })).toHaveAttribute("aria-keyshortcuts", "1");
      expect(actions.getByRole("link", { name: "History" })).toHaveAttribute("aria-keyshortcuts", "2");
      expect(actions.getByRole("link", { name: "Back to practice papers" })).toHaveAttribute("aria-keyshortcuts", "3");

      await userEvent.keyboard("2");
      await waitFor(() => expect(router.state.location.pathname).toBe(`/practice/papers/${OOP}/history`));
      // In the history the numbers are the attempts; Backspace returns to the paper.
      await userEvent.keyboard("1");
      await waitFor(() => expect(router.state.location.pathname).toMatch(/\/practice\/attempts\/.+\/result$/));
      await userEvent.keyboard("{Backspace}");
      await waitFor(() => expect(router.state.location.pathname).toBe(`/practice/papers/${OOP}`));
      await userEvent.keyboard("{Backspace}");
      await waitFor(() => expect(router.state.location.pathname).toBe("/practice"));
    });
  });

  describe("another account on the same device", () => {
    it("shows the next student none of the previous student's cache, attempts or drafts", async () => {
      const client = newClient();
      const gatewayA = createDemoGateway();
      const gatewayB = createDemoGateway();
      const attemptA = await submitted(gatewayA, OOP, [pick("oop-1", "oop-1-o1")]);
      const { attemptId: activeA } = await gatewayA.startAttempt(ESSAY, "start-a");

      // Student A opens the catalogue, the result and the player (which stores its place).
      const a1 = renderAt("/practice", { gateway: gatewayA, studentId: "student-a", client });
      expect(await within(await paperCard(/Object-oriented basics/)).findByText("1 attempt submitted")).toBeInTheDocument();
      a1.unmount();
      const a2 = renderAt(`/practice/attempts/${attemptA}/result`, { gateway: gatewayA, studentId: "student-a", client });
      expect(await screen.findByText("1 of 4 points")).toBeInTheDocument();
      a2.unmount();
      const a3 = renderAt(`/practice/attempts/${activeA}`, { gateway: gatewayA, studentId: "student-a", client });
      await userEvent.click(await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 }));
      await waitFor(() => expect(sessionStorage.getItem(`learnable.practice.student-a.${activeA}.position`)).toContain("inh-1"));
      a3.unmount();

      // Student B signs in on the same device, with the same query cache.
      const b1 = renderAt("/practice", { gateway: gatewayB, studentId: "student-b", client });
      const card = await paperCard(/Object-oriented basics/);
      expect(await within(card).findByText("Not attempted yet")).toBeInTheDocument();
      expect(screen.queryByText("Attempt in progress")).not.toBeInTheDocument();
      b1.unmount();

      const b2 = renderAt(`/practice/attempts/${attemptA}/result`, { gateway: gatewayB, studentId: "student-b", client });
      expect(await screen.findByText("This attempt does not exist, or it is not yours, so there is no result to show.")).toBeInTheDocument();
      expect(screen.queryByText("1 of 4 points")).not.toBeInTheDocument();
      b2.unmount();

      // Every cache entry and every stored draft key names its student.
      const keys = client.getQueryCache().getAll().map((query) => query.queryKey);
      expect(keys.every((key) => key[0] === "practice" && (key[1] === "student-a" || key[1] === "student-b"))).toBe(true);
      expect(Object.keys(sessionStorage).some((key) => key.includes("student-b"))).toBe(false);
    }, 15_000);
  });

  it("draws no paper outside a data source, instead of inventing data", async () => {
    renderAt(`/practice/papers/${OOP}`, { gateway: null });
    expect(await screen.findByRole("heading", { level: 1, name: "Practice papers are not available here" })).toBeInTheDocument();
    expect(screen.queryByText(/Demo data/)).not.toBeInTheDocument();
  });
});
