import type { LucideIcon } from "lucide-react";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Clock,
  CreditCard,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Palette,
  Settings,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";
import type { BreadcrumbItem } from "@/components/common/Breadcrumb";

export interface NavItemConfig {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
}

export const WAYTONE_NAV_ITEMS: NavItemConfig[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    path: "/",
    icon: LayoutDashboard,
    description: "Waytone ERP workspace overview and UI foundation readiness.",
  },
  {
    key: "admissions",
    label: "Admissions",
    path: "/admissions",
    icon: UserPlus,
    description: "Navigation placeholder for future student enquiries and admissions.",
  },
  {
    key: "students",
    label: "Students",
    path: "/students",
    icon: GraduationCap,
    description: "Navigation placeholder for future student profiles and enrollments.",
  },
  {
    key: "parents",
    label: "Parents",
    path: "/parents",
    icon: UsersRound,
    description: "Navigation placeholder for future parent and guardian records.",
  },
  {
    key: "courses",
    label: "Courses",
    path: "/courses",
    icon: BookOpen,
    description: "Navigation placeholder for future curriculum and course catalogs.",
  },
  {
    key: "batches",
    label: "Batches",
    path: "/batches",
    icon: Layers,
    description: "Navigation placeholder for future cohort and batch management.",
  },
  {
    key: "classes",
    label: "Classes",
    path: "/classes",
    icon: CalendarClock,
    description: "Navigation placeholder for future class schedules and sessions.",
  },
  {
    key: "mentors",
    label: "Mentors",
    path: "/mentors",
    icon: UserCheck,
    description: "Navigation placeholder for future mentor assignments and availability.",
  },
  {
    key: "employees",
    label: "Employees",
    path: "/employees",
    icon: Users,
    description: "Navigation placeholder for future staff directory and roles.",
  },
  {
    key: "hr-attendance",
    label: "HR & Attendance",
    path: "/hr-attendance",
    icon: Clock,
    description: "Navigation placeholder for future attendance and leave workflows.",
  },
  {
    key: "tasks",
    label: "Tasks",
    path: "/tasks",
    icon: CheckSquare,
    description: "Navigation placeholder for future task assignments and tracking.",
  },
  {
    key: "performance",
    label: "Performance",
    path: "/performance",
    icon: Award,
    description: "Navigation placeholder for future performance reviews and metrics.",
  },
  {
    key: "finance",
    label: "Finance",
    path: "/finance",
    icon: Wallet,
    description: "Navigation placeholder for future income, expenses, and accounting.",
  },
  {
    key: "fees",
    label: "Fee Management",
    path: "/fees",
    icon: CreditCard,
    description: "Navigation placeholder for future fee plans, billing, and receipts.",
  },
  {
    key: "reports",
    label: "Reports",
    path: "/reports",
    icon: BarChart3,
    description: "Navigation placeholder for future academic and financial reports.",
  },
  {
    key: "notifications",
    label: "Notifications",
    path: "/notifications",
    icon: Bell,
    description: "Navigation placeholder for future system alerts and reminders.",
  },
  {
    key: "settings",
    label: "Settings",
    path: "/settings",
    icon: Settings,
    description: "Navigation placeholder for future workspace and appearance preferences.",
  },
];

export interface RouteMeta {
  title: string;
  breadcrumbs: BreadcrumbItem[];
  description?: string;
}

export const DESIGN_SYSTEM_NAV_META: NavItemConfig = {
  key: "design-system",
  label: "UI Design System",
  path: "/design-system",
  icon: Palette,
  description: "Reusable UI components, states, and theme verification gallery.",
};

export function resolveRouteMeta(pathname: string): RouteMeta {
  if (pathname === "/") {
    return {
      title: "Dashboard",
      breadcrumbs: [{ label: "Waytone ERP", href: "/" }, { label: "Dashboard" }],
      description: WAYTONE_NAV_ITEMS[0].description,
    };
  }

  if (pathname === DESIGN_SYSTEM_NAV_META.path) {
    return {
      title: DESIGN_SYSTEM_NAV_META.label,
      breadcrumbs: [
        { label: "Waytone ERP", href: "/" },
        { label: DESIGN_SYSTEM_NAV_META.label },
      ],
      description: DESIGN_SYSTEM_NAV_META.description,
    };
  }

  const match = WAYTONE_NAV_ITEMS.find((item) => item.path === pathname);
  if (match) {
    return {
      title: match.label,
      breadcrumbs: [{ label: "Waytone ERP", href: "/" }, { label: match.label }],
      description: match.description,
    };
  }

  return {
    title: "Page Not Found",
    breadcrumbs: [{ label: "Waytone ERP", href: "/" }, { label: "Not Found" }],
  };
}
