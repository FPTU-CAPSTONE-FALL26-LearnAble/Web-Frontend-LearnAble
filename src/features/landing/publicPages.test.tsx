import { render, screen, waitFor, within } from "@testing-library/react";
import { transferableAbortController } from "node:util";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { PublicLayout } from "@/features/landing/components/PublicLayout";
import { ChallengesRoute } from "@/features/landing/routes/ChallengesRoute";
import { HowItWorksRoute } from "@/features/landing/routes/HowItWorksRoute";
import { LandingRoute } from "@/features/landing/routes/LandingRoute";
import { PublicAccessibilityRoute } from "@/features/landing/routes/PublicAccessibilityRoute";
import { SolutionRoute } from "@/features/landing/routes/SolutionRoute";
import { challenges, solution } from "@/features/landing/content";
import { landing } from "@/features/landing/redesignContent";
import { onAnnounce } from "@/shared/a11y/announcer";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";

import { UniversityRegistrationRoute } from "./routes/UniversityRegistrationRoute";

function view(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <PublicLayout />,
        children: [
          { path: "/", element: <LandingRoute /> },
          { path: "/challenges", element: <ChallengesRoute /> },
          { path: "/solution", element: <SolutionRoute /> },
          { path: "/how-it-works", element: <HowItWorksRoute /> },
          { path: "/accessibility", element: <PublicAccessibilityRoute /> },
          {
            path: "/register-university",
            element: <UniversityRegistrationRoute />,
          },
        ],
      },
      { path: "/student/login", element: <h1>Sign-in page</h1> },
    ],
    { initialEntries: [path] },
  );
  const rendered = render(<RouterProvider router={router} />);
  return { router, ...rendered };
}

const pages = [
  ["/", "A more inclusive university starts here.", "Home — LearnAble"],
  [
    "/challenges",
    "Getting into university is only the first barrier.",
    "The challenge — LearnAble",
  ],
  [
    "/solution",
    "One platform that answers each barrier.",
    "Our solution — LearnAble",
  ],
  [
    "/how-it-works",
    "Every role works from the same information.",
    "How it works — LearnAble",
  ],
  [
    "/accessibility",
    "Built to be used without sight, and with low vision.",
    "Accessibility — LearnAble",
  ],
] as const;

describe("public site", () => {
  beforeAll(() => {
    // Node's Request requires a Node signal, rather than jsdom's AbortSignal.
    vi.stubGlobal("AbortController", function () {
      return transferableAbortController();
    });
    // jsdom does not scroll; the layout resets the scroll on each new page.
    window.scrollTo = vi.fn();
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => localStorage.clear());

  it.each(pages)(
    "%s is its own page with a heading, a tab title and no axe violations",
    async (path, heading, title) => {
      const { container } = view(path);
      const h1 = screen.getByRole("heading", { level: 1, name: heading });
      // Opening a page reads only its key and name, so focus stays off its content.
      expect(h1).not.toHaveFocus();
      expect(document.title).toBe(title);
      await expectNoAxeViolations(container);
    },
  );

  it("names every page in the navigation and marks the current one", () => {
    view("/solution");
    const nav = screen.getByRole("navigation", { name: "Site pages" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Home",
      "The challenge",
      "Our solution",
      "How it works",
      "Accessibility",
      "For universities",
      "Download",
    ]);
    expect(
      within(nav).getByRole("link", { name: "Our solution" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Home" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("leads from the home page to each topic page and on to the next one", async () => {
    const user = userEvent.setup();
    const { router } = view("/");
    const main = screen.getByRole("main");
    await user.click(within(main).getByRole("link", { name: /The challenge/ }));
    expect(router.state.location.pathname).toBe("/challenges");

    await user.click(
      screen.getByRole("link", { name: "Next: See how LearnAble responds" }),
    );
    expect(router.state.location.pathname).toBe("/solution");
    expect(screen.getByRole("main")).not.toContainElement(document.activeElement as HTMLElement);
  });

  it("pairs every barrier on the challenge page with an answer on the solution page", () => {
    expect(solution.items.map((item) => item.barrier)).toEqual(
      challenges.items.map((item) => item.title),
    );
  });

  it("states no figures, since none of them could be sourced", () => {
    for (const [path] of pages) {
      const { unmount } = view(path);
      // The text-size choices (100%, 150% …) are controls, not claims.
      const copy = screen.getByRole("main").cloneNode(true) as HTMLElement;
      copy.querySelectorAll("select").forEach((select) => select.remove());
      expect(copy.textContent).not.toMatch(
        /\d+\s*(%|percent|students|universities)/i,
      );
      unmount();
    }
  });

  it("lets a guest change the text size from the accessibility page and keeps it in this browser", async () => {
    const user = userEvent.setup();
    view("/accessibility");
    await user.selectOptions(
      within(screen.getByRole("main")).getByLabelText("Text size"),
      "150",
    );
    expect(
      document.documentElement.style.getPropertyValue("--text-scale"),
    ).toBe("1.5");
    expect(localStorage.getItem("learnable.textScale.guest")).toBe("150");
  });

  it("puts every page and sign-in on numbered buttons in the bottom bar", async () => {
    const user = userEvent.setup();
    const { router } = view("/");
    const bar = screen.getByRole("navigation", { name: "Keyboard keys" });
    expect(
      within(bar)
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-keyshortcuts")),
    ).toEqual(["1", "2", "3", "4", "5", "6", "7", "0"]);
    await user.keyboard("3");
    expect(router.state.location.pathname).toBe("/solution");
    await user.keyboard("0");
    expect(router.state.location.pathname).toBe("/student/login");
  });

  it("says the key and name of each page on arrival, so the numbers can be learnt", async () => {
    const user = userEvent.setup();
    const heard: string[] = [];
    const stop = onAnnounce((message) => heard.push(message));
    view("/");
    expect(heard).toContain("Page 1: Home");
    await user.keyboard("3");
    expect(heard.at(-1)).toBe("Page 3: Our solution");
    await user.keyboard("6");
    expect(heard.at(-1)).toBe("Page 6: For universities");
    // Only that is said: the page itself is read when the visitor moves into it.
    expect(heard.filter((message) => message.includes("universit"))).toEqual(["Page 6: For universities"]);
    expect(screen.getByRole("main")).not.toContainElement(document.activeElement as HTMLElement);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("main")).toContainElement(document.activeElement as HTMLElement);
    stop();
  });

  it("gives university registration its own page in the menu, with key 6, and points to it from home", async () => {
    const user = userEvent.setup();
    const { router } = view("/");
    const menu = screen.getByRole("navigation", { name: "Site pages" });
    expect(
      within(menu).getByRole("link", { name: "For universities" }),
    ).toHaveAttribute("href", "/register-university");
    expect(
      screen.getByRole("link", { name: /Register your university/ }),
    ).toHaveAttribute("href", "/register-university");
    // The form itself is no longer on the home page.
    expect(screen.queryByLabelText(/University name/)).not.toBeInTheDocument();
    await user.keyboard("6");
    expect(router.state.location.pathname).toBe("/register-university");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Bring LearnAble to your university.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/University name/)).toBeInTheDocument();
  });

  it("offers sign-in from every page", () => {
    view("/how-it-works");
    const signIn = screen.getAllByRole("link", { name: /Sign in/ })[0];
    expect(screen.getByRole("banner")).toContainElement(signIn);
    // The public site is for students: it opens the accessible student sign-in.
    expect(signIn).toHaveAttribute("href", "/student/login");
  });

  it("puts the header tools in one row that ← and → cross, and A opens Accessibility ready to use", async () => {
    const user = userEvent.setup();
    view("/");
    const banner = within(screen.getByRole("banner"));
    const english = banner.getByRole("button", { name: "English" });
    const accessibility = banner.getByRole("button", { name: /Accessibility/ });
    expect(accessibility).toHaveAttribute("aria-keyshortcuts", "A");
    if (accessibility.getAttribute("aria-expanded") === "true") await user.click(accessibility);

    // The language pair is its own short row above the brand.
    english.focus();
    await user.keyboard("{ArrowRight}");
    expect(banner.getByRole("button", { name: "Tiếng Việt" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(english).toHaveFocus();

    const audioGuide = banner.getByRole("button", { name: /Audio guide/ });
    audioGuide.focus();
    await user.keyboard("{ArrowRight}");
    expect(banner.getByRole("button", { name: /Spoken confirmations/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(banner.getByRole("link", { name: /Sign in/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(accessibility).toHaveFocus();
    await user.keyboard("{Home}");
    expect(audioGuide).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(audioGuide).not.toHaveFocus();

    const menu = within(screen.getByRole("navigation", { name: "Site pages" }));
    menu.getByRole("link", { name: "Home" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(menu.getByRole("link", { name: "The challenge" })).toHaveFocus();

    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("a");
    expect(accessibility).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(banner.getByLabelText("Text size")).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(accessibility).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps Accessibility in the header, and a visitor's theme in this browser", async () => {
    const user = userEvent.setup();
    view("/");
    const banner = within(screen.getByRole("banner"));
    const toggle = banner.getByRole("button", { name: /Accessibility/ });
    if (toggle.getAttribute("aria-expanded") !== "true") await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await user.click(banner.getByRole("radio", { name: /Dark/ }));
    expect(localStorage.getItem("learnable.contrastTheme.guest")).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    await user.click(banner.getByRole("radio", { name: /Light/ }));
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("provides university and student actions and describes all three new images", () => {
    view("/");
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: landing.partner })).toHaveAttribute(
      "href",
      "/register-university",
    );
    expect(main.getByRole("link", { name: landing.student })).toHaveAttribute(
      "href",
      "/student/login",
    );
    expect(main.getAllByRole("img")).toHaveLength(3);
    for (const image of main.getAllByRole("img"))
      expect(image).toHaveAttribute(
        "alt",
        expect.stringContaining("Illustrative scene"),
      );
  });

  it("toggles mobile navigation and returns focus to the menu button on Escape", async () => {
    const user = userEvent.setup();
    view("/");
    const menu = screen.getByRole("button", { name: "Menu" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    await user.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });
});
