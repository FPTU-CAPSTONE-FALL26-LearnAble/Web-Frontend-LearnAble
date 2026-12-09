import {
  Activity,
  ChevronDown,
  Hand,
  Inbox,
  Keyboard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MonitorDown,
  Network,
  Settings2,
  University,
  UserCog,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router";
import type { User } from "@/api/auth";
import { Avatar, AvatarFallback } from "@/shared/ui/primitives/avatar";
import { BrandIdentity } from "@/components/BrandIdentity";
import { Button } from "@/shared/ui/primitives/button";
import { Separator } from "@/shared/ui/primitives/separator";
import { cn } from "@/lib/utils";

type Item = { label: string; path: string; icon: LucideIcon };
type Group = { label: string; id: string; icon: LucideIcon; items: Item[] };

export const adminNavigation: { dashboard: Item; groups: Group[] } = {
  dashboard: {
    label: "Dashboard",
    path: "/admin/dashboard",
    icon: LayoutDashboard,
  },
  /*
   * 05/11/2026 role split: departments, majors, subjects, topics, curriculums,
   * semesters and profiles moved to University Staff. Their route files stay in
   * `features/admin/routes/` until the Staff workspace takes them.
   */
  groups: [
    {
      label: "Organisation",
      id: "organisation",
      icon: Network,
      items: [
        {
          label: "Universities",
          path: "/admin/universities",
          icon: University,
        },
        {
          label: "University requests",
          path: "/admin/university-requests",
          icon: Inbox,
        },
      ],
    },
    {
      label: "People",
      id: "people",
      icon: Users,
      items: [{ label: "User accounts", path: "/admin/users", icon: UserCog }],
    },
    {
      label: "System",
      id: "system",
      icon: Activity,
      items: [
        { label: "System monitoring", path: "/admin/monitoring", icon: Activity },
        { label: "System announcements", path: "/admin/announcements", icon: Megaphone },
        { label: "Exam app", path: "/admin/exam-app", icon: MonitorDown },
      ],
    },
    {
      label: "Exam accessibility",
      id: "accessibility",
      icon: Settings2,
      items: [
        // "Voices and themes" (/admin/voice-settings) is hidden for now; its page is kept in VoiceSettingsRoute.
        {
          label: "Keyboard shortcuts",
          path: "/admin/exam-shortcuts",
          icon: Keyboard,
        },
        {
          label: "Hand gestures",
          path: "/admin/gesture-settings",
          icon: Hand,
        },
      ],
    },
  ],
};

const itemClasses = (active: boolean, nested: boolean) =>
  cn(
    "flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 text-left text-sm font-semibold transition-colors",
    nested ? "py-2" : "py-2.5",
    active
      ? "border-sidebar-primary/30 bg-sidebar-accent text-sidebar-accent-foreground"
      : "border-transparent text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  );

/** A count in words for screen readers, e.g. "3" read as "3 new". */
function CountBadge({ count }: { count: number }) {
  return (
    <span className="ml-auto inline-flex min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-extrabold text-primary-foreground tabular-nums">
      {count}
      <span className="sr-only"> new</span>
    </span>
  );
}

function NavGroup({
  group,
  activePath,
  counts,
  onNavigate,
}: {
  group: Group;
  activePath: string;
  counts: Record<string, number>;
  onNavigate?: () => void;
}) {
  const groupActive = group.items.some(
    (item) =>
      item.path === activePath || activePath.startsWith(`${item.path}/`),
  );
  const [open, setOpen] = useState(groupActive);
  // A descendant becoming active must always reveal its group.
  useEffect(() => {
    if (groupActive) setOpen(true);
  }, [groupActive]);
  const GroupIcon = group.icon;
  const groupCount = group.items.reduce((sum, item) => sum + (counts[item.path] ?? 0), 0);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`admin-nav-${group.id}`}
        onClick={() => setOpen((value) => !value)}
        className={itemClasses(groupActive, false)}
      >
        <GroupIcon aria-hidden className="size-5 shrink-0" />
        <span className="flex-1">{group.label}</span>
        {/* Collapsed, the group still shows what waits inside it. */}
        {!open && groupCount > 0 ? <CountBadge count={groupCount} /> : null}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? (
        <div
          id={`admin-nav-${group.id}`}
          className="ml-5 mt-1 space-y-1 border-l border-border pl-3"
        >
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onNavigate}
                className={({ isActive }) => itemClasses(isActive, true)}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                {item.label}
                {counts[item.path] ? <CountBadge count={counts[item.path]} /> : null}
              </NavLink>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function AdminSidebar({
  activePath,
  user,
  onSignOut,
  onNavigate,
  counts = {},
}: {
  activePath: string;
  user: User;
  onSignOut: () => void;
  onNavigate?: () => void;
  /** Items waiting for attention, keyed by item path; the layout reads them. */
  counts?: Record<string, number>;
}) {
  const initials =
    user.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "AD";
  const DashboardIcon = adminNavigation.dashboard.icon;
  return (
    <div className="admin-scroll flex h-full flex-col overflow-y-auto bg-white px-4 py-4">
      <div className="border-b border-border px-1 pb-4">
        <BrandIdentity lecturer roleLabel={user.role || "Admin"} />
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-border p-3">
        <Avatar size="lg">
          <AvatarFallback>
            <span className="font-bold">{initials}</span>
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold">{user.fullName}</p>
          <p className="text-xs text-muted-foreground">System Administration</p>
        </div>
      </div>
      <nav aria-label="Admin navigation" className="mt-5 space-y-1">
        <NavLink
          to={adminNavigation.dashboard.path}
          end
          onClick={onNavigate}
          className={({ isActive }) => itemClasses(isActive, false)}
        >
          <DashboardIcon aria-hidden className="size-5 shrink-0" />
          {adminNavigation.dashboard.label}
        </NavLink>
        {adminNavigation.groups.map((group) => (
          <NavGroup
            key={group.id}
            group={group}
            activePath={activePath}
            counts={counts}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      <div className="mt-auto pt-8">
        <Separator className="mb-4" />
        <div className="flex items-center gap-2 px-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{user.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">
              System administrator
            </p>
          </div>
          <Button variant="ghost" size="icon" className="size-11" asChild>
            <NavLink
              to="/admin/account/password"
              onClick={onNavigate}
              aria-label="Change password"
              title="Change password"
            >
              <KeyRound aria-hidden />
            </NavLink>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            onClick={onSignOut}
          >
            <LogOut aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
