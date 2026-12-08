import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KeyBadge, shortcut, usePageShortcuts } from "./pageShortcuts";

function Page({ onOpen, onBack, dialog = false }: { onOpen: (n: number) => void; onBack: () => void; dialog?: boolean }) {
  usePageShortcuts({ Backspace: onBack, "/": () => screen.getByRole("searchbox").focus() });
  return (
    <main>
      <input type="search" aria-label="Search" />
      {[1, 2].map((n) => (
        <button key={n} type="button" onClick={() => onOpen(n)} {...shortcut(n)}>
          <KeyBadge value={n} />
          Item {n}
        </button>
      ))}
      <button type="button" {...shortcut(null)}>
        Plain
      </button>
      <button type="button" onClick={() => onOpen(100)} {...shortcut("K")}>
        Play
      </button>
      <button type="button" aria-disabled onClick={() => onOpen(200)} {...shortcut("S")}>
        Stop
      </button>
      {dialog ? <div role="dialog" aria-label="Confirm" /> : null}
    </main>
  );
}

describe("usePageShortcuts", () => {
  it("presses the control with that number and names the key for assistive technology", async () => {
    const onOpen = vi.fn();
    render(<Page onOpen={onOpen} onBack={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Item 2" })).toHaveAttribute("aria-keyshortcuts", "2");
    expect(screen.getByRole("button", { name: "Plain" })).not.toHaveAttribute("aria-keyshortcuts");
    await userEvent.keyboard("2");
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(2);
    expect(screen.getByRole("button", { name: "Item 2" })).toHaveFocus();
    await userEvent.keyboard("7"); // nothing carries 7
    expect(onOpen).toHaveBeenCalledTimes(1);
    // A letter works the same way, in either case; a control switched off is not pressed.
    await userEvent.keyboard("k");
    expect(onOpen).toHaveBeenLastCalledWith(100);
    await userEvent.keyboard("s");
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("runs the page's own keys, but never while typing, with a modifier or under a dialog", async () => {
    const onOpen = vi.fn();
    const onBack = vi.fn();
    const view = render(<Page onOpen={onOpen} onBack={onBack} />);
    await userEvent.keyboard("{Backspace}");
    expect(onBack).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Control>}1{/Control}");
    expect(onOpen).not.toHaveBeenCalled();

    await userEvent.keyboard("/");
    expect(screen.getByRole("searchbox")).toHaveFocus();
    await userEvent.keyboard("1{Backspace}");
    expect(onOpen).not.toHaveBeenCalled();
    expect(onBack).toHaveBeenCalledTimes(1);

    view.rerender(<Page onOpen={onOpen} onBack={onBack} dialog />);
    screen.getByRole("searchbox").blur();
    await userEvent.keyboard("1{Backspace}");
    expect(onOpen).not.toHaveBeenCalled();
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
