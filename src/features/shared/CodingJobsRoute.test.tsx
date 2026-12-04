import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ getCodingJobs: vi.fn(), retryCodingJob: vi.fn() }));
vi.mock("@/api/coding", () => api);

import { CodingJobsRoute } from "./CodingJobsRoute";

it("loads the failed attempt directly from a grading review link", async () => {
  api.getCodingJobs.mockResolvedValue([]);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/examiner/coding-jobs?attemptId=attempt-1"]}>
        <CodingJobsRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByRole("textbox", { name: "Attempt ID" })).toHaveValue("attempt-1");
  await waitFor(() => expect(api.getCodingJobs).toHaveBeenCalledWith("attempt-1", false));
});
