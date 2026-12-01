import { afterEach, beforeEach, expect, it, vi as mock } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { LocaleRoot } from "@/app/LocaleRoot";
import { LanguageSwitch } from "@/lib/i18n/LanguageSwitch";
import { useLocaleStore } from "@/lib/i18n/localeStore";
import { setLocale } from "@/shared/strings/catalog";
import { vi } from "@/shared/strings/vi";

function Page() {
  return (
    <main>
      <h1>{vi.home.title}</h1>
      <LanguageSwitch />
    </main>
  );
}

const renderAt = (path: string) =>
  render(
    <RouterProvider
      router={createMemoryRouter(
        [{ element: <LocaleRoot />, children: [{ path: "/home", element: <Page /> }, { path: "/lecturer", element: <Page /> }] }],
        { initialEntries: [path] },
      )}
    />,
  );

beforeEach(() => {
  mock.stubGlobal("speechSynthesis", { getVoices: () => [], cancel: mock.fn(), speak: mock.fn() });
  useLocaleStore.setState({ locale: "en" });
});
afterEach(() => {
  cleanup();
  act(() => setLocale("en"));
  mock.unstubAllGlobals();
});

it("starts in English and switches the page to Vietnamese from the navbar", async () => {
  renderAt("/home");
  expect(screen.getByRole("heading", { name: "Main menu" })).toBeInTheDocument();
  const group = screen.getByRole("group", { name: "Language" });
  expect(group).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");

  await userEvent.click(screen.getByRole("button", { name: "Tiếng Việt" }));
  expect(screen.getByRole("heading", { name: "Menu chính" })).toBeInTheDocument();
  expect(screen.getByRole("group", { name: "Ngôn ngữ" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Tiếng Việt" })).toHaveAttribute("aria-pressed", "true");
  expect(document.documentElement.lang).toBe("vi");
  expect(useLocaleStore.getState().locale).toBe("vi");
});

it("toggles the language with Alt+L", async () => {
  renderAt("/home");
  await userEvent.keyboard("{Alt>}l{/Alt}");
  expect(screen.getByRole("heading", { name: "Menu chính" })).toBeInTheDocument();
  await userEvent.keyboard("{Alt>}l{/Alt}");
  expect(screen.getByRole("heading", { name: "Main menu" })).toBeInTheDocument();
});

it("keeps staff pages in English whatever the student chose", () => {
  useLocaleStore.setState({ locale: "vi" });
  renderAt("/lecturer");
  expect(screen.getByRole("heading", { name: "Main menu" })).toBeInTheDocument();
  expect(document.documentElement.lang).toBe("en");
});
