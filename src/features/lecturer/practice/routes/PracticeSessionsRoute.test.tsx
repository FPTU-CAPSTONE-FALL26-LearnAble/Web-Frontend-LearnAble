import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { PracticeSessionsRoute } from "./PracticeSessionsRoute";

const api = vi.hoisted(() => ({ getExamPaperBank: vi.fn(), getPracticeSessions: vi.fn() }));
vi.mock("@/api/exams", () => ({ getExamPaperBank: api.getExamPaperBank }));
vi.mock("@/api/practiceSessions", () => ({ getPracticeSessions: api.getPracticeSessions }));

it("offers a direct path to create a Practice paper before a session", async () => {
  api.getExamPaperBank.mockResolvedValue([]);
  api.getPracticeSessions.mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><PracticeSessionsRoute /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Create and publish a Practice paper before opening a session.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Create Practice paper" })).toHaveAttribute("href", "/lecturer/exam-papers/new/setup?purpose=practice");
});
