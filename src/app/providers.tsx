import { useEffect, type ReactNode } from "react";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { LiveRegion } from "@/shared/a11y/LiveRegion";
import { Toaster, toast } from "@/shared/ui/primitives/toast";
import { announce } from "@/shared/a11y/announcer";
import { vi } from "@/shared/strings/vi";
import { ApiFailure } from "@/api/client";
import { followSessionFromOtherTabs } from "@/features/auth/store/authStore";
import { listenForActions } from "@/lib/a11y/actionFeedback";
import { listenForTyping } from "@/lib/a11y/typingEcho";
import { listenForAnnouncements, listenForFirstVisit, listenForStopKeys, playCue, speak } from "@/lib/a11y/feedback";

/** Mọi lỗi query đều announce — lỗi im lặng là vô hình với sinh viên khiếm thị (§10). */
export function describeError(error: unknown): string {
  if (error instanceof ApiFailure) {
    if (error.serverMessage) return error.serverMessage;
    switch (error.detail.kind) {
      case "network":
        return vi.errors.network;
      case "unauthorized":
        return vi.errors.unauthorized;
      case "not_found":
        return vi.errors.notFound;
      case "server": {
        const detail =
          error.detail.errors?.find(Boolean) ?? error.detail.message;
        if (detail) return detail;
        if (error.detail.status === 409)
          return "An account with the same user code or email already exists.";
        return vi.errors.server;
      }
      case "parse":
        return vi.errors.unknown;
    }
  }
  return vi.errors.unknown;
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // A query that shows its own inline state (for example audio that does not exist yet) opts out.
      if (query.meta?.silent) return;
      const message = describeError(error);
      // Toast tự có aria-live — không gọi announce() song song để NVDA khỏi đọc hai lần.
      toast({ title: vi.common.error, description: message, variant: "error" });
      // The toast is read by a screen reader; the tone and the opt-in voice are for everyone else.
      playCue("error");
      speak(message);
    },
  }),
  defaultOptions: {
    queries: {
      // A missing resource or an ended session will not succeed on a second try.
      retry: (failureCount, error) =>
        failureCount < 1 &&
        !(
          error instanceof ApiFailure &&
          (error.detail.kind === "unauthorized" || error.detail.kind === "not_found")
        ),
      staleTime: 30_000,
    },
  },
});

export { announce };

export function Providers({ children }: { children: ReactNode }) {
  // Every announcement and every action is confirmed with a tone, and in words when
  // "Read confirmations aloud" is on (lib/a11y/feedback, lib/a11y/actionFeedback).
  useEffect(listenForAnnouncements, []);
  useEffect(listenForActions, []);
  // Ctrl or Esc stops the voice at once.
  useEffect(listenForStopKeys, []);
  useEffect(listenForTyping, []);
  // A device that has never used LearnAble hears, once, that the site can read itself aloud.
  useEffect(() => listenForFirstVisit(() => vi.app.feedback.welcome), []);
  // Another tab signed in as someone else: this tab follows, without the previous person's data.
  useEffect(() => followSessionFromOtherTabs(() => queryClient.clear()), []);
  return (
    <QueryClientProvider client={queryClient}>
      <LiveRegion />
      {children}
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
