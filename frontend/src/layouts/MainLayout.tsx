import * as React from "react";
import {
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  User,
  X,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import waytoneLogo from "@/assets/waytone-logo.svg";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { EmptyState } from "@/components/common/EmptyState";
import { SearchInput } from "@/components/common/SearchInput";
import { useApp, useAuth, useTheme } from "@/hooks";
import { WAYTONE_ORGANIZATION } from "@/services";
import { TeamChatWidget } from "@/modules/crm/components/TeamChatWidget";
import { cn } from "@/utils";
import {
  DESIGN_SYSTEM_NAV_META,
  filterNavigationForRole,
  resolveRouteMeta,
} from "@/routes/navigation";

export const MainLayout: React.FC = () => {
  const { isSidebarCollapsed, toggleSidebarCollapsed } = useApp();
  const { session, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [isMobileOpen, setIsMobileOpen] = React.useState(false);
  const [isCrmOpen, setIsCrmOpen] = React.useState(() =>
    location.pathname.startsWith("/crm"),
  );
  const [globalQuery, setGlobalQuery] = React.useState("");
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const searchContainerRef = React.useRef<HTMLDivElement | null>(null);

  const canPreviewRoleDashboards = session?.role === "ceo";

  const isMarketingView =
    session?.role === "marketing_manager" ||
    (canPreviewRoleDashboards &&
      (location.pathname === "/dashboard/marketing" ||
        location.pathname.startsWith("/marketing/")));

  const isMentorView =
    session?.role === "demo_mentor" ||
    (canPreviewRoleDashboards &&
      (location.pathname === "/dashboard/mentor" ||
        location.pathname.startsWith("/mentor/")));

  const isCounsellorView =
    session?.role === "academic_counsellor" ||
    (canPreviewRoleDashboards &&
      (location.pathname === "/dashboard/counsellor" ||
        location.pathname.startsWith("/counsellor/")));

  const effectiveRole = isMarketingView
    ? "marketing_manager"
    : isMentorView
      ? "demo_mentor"
      : isCounsellorView
        ? "academic_counsellor"
        : session?.role;

  const visibleNavItems = React.useMemo(
    () => filterNavigationForRole(effectiveRole),
    [effectiveRole],
  );

  const routeMeta = React.useMemo(
    () => resolveRouteMeta(location.pathname),
    [location.pathname],
  );

  const searchableRoutes = React.useMemo(() => {
    const trimmed = globalQuery.trim().toLowerCase();
    const flattened = visibleNavItems.flatMap((item) =>
      item.children ? item.children : [item],
    );
    const pool =
      effectiveRole === "ceo" ? [...flattened, DESIGN_SYSTEM_NAV_META] : flattened;
    if (!trimmed) {
      return pool.slice(0, 7);
    }
    return pool.filter(
      (item) =>
        item.label.toLowerCase().includes(trimmed) ||
        item.description.toLowerCase().includes(trimmed),
    );
  }, [effectiveRole, globalQuery, visibleNavItems]);

  React.useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  const handleNavigateFromSearch = (path: string) => {
    navigate(path);
    setGlobalQuery("");
    setIsSearchOpen(false);
    setIsMobileOpen(false);
  };

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full overflow-x-hidden bg-background text-foreground">
        {isMobileOpen ? (
          <div
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
            onClick={() => setIsMobileOpen(false)}
            aria-hidden="true"
          />
        ) : null}

        {/* Left Collapsible Navigation Sidebar */}
        <aside
          aria-label="Waytone ERP Sidebar"
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-card text-card-foreground transition-all duration-200 lg:static",
            isSidebarCollapsed ? "lg:w-[74px]" : "lg:w-64",
            isMobileOpen ? "w-64 translate-x-0" : "w-64 -translate-x-full lg:translate-x-0",
          )}
        >
          {/* Waytone Brand Logo */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
            <NavLink
              to="/"
              onClick={() => setIsMobileOpen(false)}
              className="flex min-w-0 items-center gap-2.5 overflow-hidden focus-visible:outline-none"
            >
              <img
                src={waytoneLogo}
                alt="Waytone logo"
                className="h-9 w-9 shrink-0 rounded-lg shadow-xs"
              />
              {!isSidebarCollapsed ? (
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold tracking-tight text-foreground">
                    Waytone
                  </div>
                  <div className="truncate text-[11px] font-medium text-muted-foreground">
                    Skill Development Centre
                  </div>
                </div>
              ) : null}
            </NavLink>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsMobileOpen(false)}
              className="h-8 w-8 lg:hidden"
              aria-label="Close navigation drawer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {/* 17 Navigation Items */}
          <nav
            aria-label="Primary Module Navigation"
            className="flex-1 space-y-1 overflow-y-auto px-3 py-3"
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              if (item.children && item.children.length > 0) {
                const isGroupActive = location.pathname.startsWith(item.path);
                const expanded = isCrmOpen || isGroupActive;
                return (
                  <div key={item.key} className="space-y-1">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => {
                        if (isSidebarCollapsed) {
                          navigate(item.path);
                          setIsMobileOpen(false);
                        } else {
                          setIsCrmOpen((prev) => !prev);
                        }
                      }}
                      title={isSidebarCollapsed ? item.label : undefined}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isGroupActive
                          ? "bg-secondary font-semibold text-primary"
                          : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground",
                        isSidebarCollapsed && "lg:justify-center lg:px-2",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!isSidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                      </span>
                      {!isSidebarCollapsed ? (
                        <ChevronDown
                          className={cn(
                            "h-3.5 w-3.5 shrink-0 transition-transform",
                            expanded ? "rotate-180" : "",
                          )}
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>

                    {!isSidebarCollapsed && expanded ? (
                      <div className="space-y-0.5 pl-4">
                        {item.children.map((child) => {
                          const ChildIcon = child.icon;
                          return (
                            <NavLink
                              key={child.key}
                              to={child.path}
                              end={child.path === "/crm"}
                              onClick={() => setIsMobileOpen(false)}
                              className={({ isActive }) =>
                                cn(
                                  "flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  isActive
                                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                                    : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground",
                                )
                              }
                            >
                              <ChildIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{child.label}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              }

              return (
                <NavLink
                  key={item.key}
                  to={item.path}
                  end={item.path === "/"}
                  onClick={() => setIsMobileOpen(false)}
                  title={isSidebarCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                        : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground",
                      isSidebarCollapsed && "lg:justify-center lg:px-2",
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!isSidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                </NavLink>
              );
            })}
          </nav>

          {/* UI Design System + Workspace Profile Footer */}
          <div className="shrink-0 space-y-2 border-t border-border p-3">
            {canPreviewRoleDashboards && effectiveRole !== "ceo" ? (
              <NavLink
                to="/dashboard/ceo"
                onClick={() => setIsMobileOpen(false)}
                title={isSidebarCollapsed ? "Back to CEO Dashboard" : undefined}
                className="flex items-center gap-3 rounded-lg border border-primary/30 bg-secondary/70 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!isSidebarCollapsed ? (
                  <span className="truncate">Back to CEO Dashboard</span>
                ) : null}
              </NavLink>
            ) : null}

            {effectiveRole === "ceo" ? (
              <NavLink
                to={DESIGN_SYSTEM_NAV_META.path}
                onClick={() => setIsMobileOpen(false)}
                title={isSidebarCollapsed ? DESIGN_SYSTEM_NAV_META.label : undefined}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg border px-3 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "border-primary/40 bg-secondary font-semibold text-primary"
                      : "border-border/80 bg-secondary/50 font-medium text-muted-foreground hover:bg-secondary hover:text-foreground",
                    isSidebarCollapsed && "lg:justify-center lg:px-2",
                  )
                }
              >
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!isSidebarCollapsed ? (
                  <span className="truncate">{DESIGN_SYSTEM_NAV_META.label}</span>
                ) : null}
              </NavLink>
            ) : null}

            <div
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2 py-1.5",
                isSidebarCollapsed && "lg:justify-center lg:px-0",
              )}
            >
              <Avatar size="sm">
                <AvatarFallback>
                  {(session?.fullName ?? "Nasim")
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {!isSidebarCollapsed ? (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {session?.fullName ?? "Nasim"}
                  </div>
                  <div className="truncate text-[11px] text-primary font-medium">
                    {session?.roleLabel ?? "CEO Workspace"}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </aside>

        {/* Main Shell Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Navigation Bar */}
          <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setIsMobileOpen(true)}
                className="h-9 w-9 shrink-0 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </Button>

              <Tooltip
                content={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                side="bottom"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleSidebarCollapsed}
                  className="hidden h-9 w-9 shrink-0 lg:inline-flex"
                  aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                  {isSidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              </Tooltip>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground sm:text-base">
                    {routeMeta.title}
                  </span>
                  <Badge variant="outline" className="hidden text-[10px] sm:inline-flex">
                    {WAYTONE_ORGANIZATION.code}
                  </Badge>
                </div>
                <Breadcrumb items={routeMeta.breadcrumbs} className="hidden md:flex" />
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Global Search UI */}
              <div ref={searchContainerRef} className="relative hidden w-56 md:block lg:w-72">
                <SearchInput
                  value={globalQuery}
                  onValueChange={(value) => {
                    setGlobalQuery(value);
                    setIsSearchOpen(true);
                  }}
                  onFocus={() => setIsSearchOpen(true)}
                  placeholder="Jump to module..."
                  aria-label="Global module search"
                  className="h-9 bg-background text-xs sm:text-sm"
                />
                {isSearchOpen ? (
                  <div className="absolute right-0 top-full z-50 mt-1.5 w-full rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-sm">
                    {searchableRoutes.length > 0 ? (
                      <div className="space-y-0.5">
                        {searchableRoutes.map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => handleNavigateFromSearch(item.path)}
                              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-secondary"
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium text-foreground">
                                {item.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                        No matching navigation route.
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Theme Switcher Button */}
              <Tooltip
                content={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
                side="bottom"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={toggleTheme}
                  className="h-9 w-9 shrink-0"
                  aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
                >
                  {theme === "light" ? (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              </Tooltip>

              {/* Notification Icon Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    aria-label="Open notifications panel"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 p-2">
                  <DropdownMenuLabel className="flex items-center justify-between">
                    <span>Notifications</span>
                    <Badge variant="outline" className="text-[10px]">
                      Placeholder
                    </Badge>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <EmptyState
                    title="No notifications"
                    description="Alerts will populate once backend modules are connected."
                    className="border-none bg-transparent py-6"
                  />
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 gap-2 px-2.5"
                    aria-label="Open workspace profile menu"
                  >
                    <Avatar className="h-6 w-6 text-[10px]">
                      <AvatarFallback>
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden text-xs font-medium sm:inline">
                      {session?.fullName ?? "Nasim"}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel>
                    <div className="font-semibold text-foreground">
                      {session?.fullName ?? "Nasim"}
                    </div>
                    <div className="text-[11px] font-normal text-muted-foreground">
                      {session?.roleLabel ?? "CEO"} · {WAYTONE_ORGANIZATION.name}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {canPreviewRoleDashboards ? (
                    <>
                      <DropdownMenuItem onSelect={() => navigate("/dashboard/ceo")}>
                        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                        <span>CEO Dashboard</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => navigate("/dashboard/marketing")}>
                        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                        <span>Marketing Dashboard</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => navigate("/dashboard/counsellor")}>
                        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                        <span>Academic Counsellor Dashboard</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => navigate("/dashboard/mentor")}>
                        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                        <span>Demo Mentor Dashboard</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  ) : null}
                  <DropdownMenuItem onSelect={() => navigate(DESIGN_SYSTEM_NAV_META.path)}>
                    <Palette className="h-4 w-4" aria-hidden="true" />
                    <span>UI Design System</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={toggleTheme}>
                    {theme === "light" ? (
                      <Moon className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Sun className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{theme === "light" ? "Enable Dark Theme" : "Enable Light Theme"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      void signOut().then(() => {
                        navigate("/login", { replace: true });
                      });
                    }}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sign Out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Responsive Main Content Surface */}
          <main className="flex-1 p-4 pb-20 sm:p-6 sm:pb-20 lg:p-8 lg:pb-20">
            <div className="mx-auto w-full max-w-7xl space-y-6">
              <Outlet />
            </div>
          </main>
        </div>
        <TeamChatWidget isSidebarCollapsed={isSidebarCollapsed} />
      </div>
    </TooltipProvider>
  );
};
