import type { LucideIcon } from "lucide-react";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  CreditCard,
  FileUp,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  ListFilter,
  Palette,
  Settings,
  ShieldCheck,
  Sliders,
  UserCheck,
  UserCircle2,
  UserPlus,
  Users,
  UsersRound,
  Wallet,
  XCircle,
} from "lucide-react";
import type { BreadcrumbItem } from "@/components/common/Breadcrumb";
import type { WaytoneAuthRole } from "@/types";
import { WAYTONE_ROLE_HOME_PATH } from "@/utils";

export interface NavSubItemConfig {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
  allowedRoles?: WaytoneAuthRole[];
}

export interface NavItemConfig {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
  allowedRoles?: WaytoneAuthRole[];
  children?: NavSubItemConfig[];
}

export const WAYTONE_CRM_SUBMENUS: NavSubItemConfig[] = [
  {
    key: "crm-dashboard",
    label: "CRM Dashboard",
    path: "/crm",
    icon: LayoutDashboard,
    description: "Real-time enquiries, conversion rate, pipeline overview, and CRM metrics.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "crm-all-leads",
    label: "All Leads",
    path: "/crm/leads",
    icon: ListFilter,
    description: "Complete enquiry directory and drag-and-drop Kanban pipeline.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "crm-my-leads",
    label: "My Leads",
    path: "/crm/my-leads",
    icon: UserCircle2,
    description: "Leads assigned directly to the signed-in employee.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor"],
  },
  {
    key: "crm-followups",
    label: "Follow-ups",
    path: "/crm/follow-ups",
    icon: Clock,
    description: "Today's, upcoming, overdue, and completed lead follow-up calls.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor"],
  },
  {
    key: "crm-demo-bookings",
    label: "Demo Bookings",
    path: "/crm/demo-bookings",
    icon: CalendarCheck,
    description: "Scheduled and completed demo class bookings.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor"],
  },
  {
    key: "crm-converted-leads",
    label: "Converted Leads",
    path: "/crm/converted-leads",
    icon: CheckCircle2,
    description: "Enquiries transactionally converted into Waytone admissions.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "crm-lost-leads",
    label: "Lost Leads",
    path: "/crm/lost-leads",
    icon: XCircle,
    description: "Closed enquiries marked as Lost with loss reason analysis.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "crm-import-leads",
    label: "Import Leads",
    path: "/crm/import",
    icon: FileUp,
    description: "Bulk upload CSV and Excel (.xlsx) enquiries with duplicate detection.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "crm-faqs",
    label: "FAQ Management",
    path: "/crm/faqs",
    icon: HelpCircle,
    description: "Course, fee, schedule, and admission FAQs.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor", "demo_mentor"],
  },
  {
    key: "crm-settings",
    label: "CRM Settings",
    path: "/crm/settings",
    icon: Sliders,
    description: "Configurable lead sources, pipeline stages, and CRM permissions.",
    allowedRoles: ["ceo"],
  },
];

export const WAYTONE_NAV_ITEMS: NavItemConfig[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    path: "/",
    icon: LayoutDashboard,
    description: "Role-specific Waytone CRM executive and operational dashboard.",
  },
  {
    key: "crm",
    label: "CRM",
    path: "/crm",
    icon: UserPlus,
    description: "Waytone CRM & Lead Management System.",
    children: WAYTONE_CRM_SUBMENUS,
  },
  {
    key: "user-management",
    label: "User Management",
    path: "/admin/users",
    icon: ShieldCheck,
    description: "Create Waytone staff accounts, assign CRM roles, and manage access.",
    allowedRoles: ["ceo"],
  },
  {
    key: "students",
    label: "Students",
    path: "/students",
    icon: GraduationCap,
    description: "Navigation placeholder for future student profiles and enrollments.",
    allowedRoles: ["ceo"],
  },
  {
    key: "parents",
    label: "Parents",
    path: "/parents",
    icon: UsersRound,
    description: "Navigation placeholder for future parent and guardian records.",
    allowedRoles: ["ceo"],
  },
  {
    key: "courses",
    label: "Courses",
    path: "/courses",
    icon: BookOpen,
    description: "Navigation placeholder for future curriculum and course catalogs.",
    allowedRoles: ["ceo"],
  },
  {
    key: "batches",
    label: "Batches",
    path: "/batches",
    icon: Layers,
    description: "Navigation placeholder for future cohort and batch management.",
    allowedRoles: ["ceo"],
  },
  {
    key: "classes",
    label: "Classes",
    path: "/classes",
    icon: CalendarClock,
    description: "Navigation placeholder for future class schedules and sessions.",
    allowedRoles: ["ceo"],
  },
  {
    key: "mentors",
    label: "Mentors",
    path: "/mentors",
    icon: UserCheck,
    description: "Navigation placeholder for future mentor assignments and availability.",
    allowedRoles: ["ceo"],
  },
  {
    key: "employees",
    label: "Employees",
    path: "/employees",
    icon: Users,
    description: "Navigation placeholder for future staff directory and roles.",
    allowedRoles: ["ceo"],
  },
  {
    key: "hr-attendance",
    label: "HR & Attendance",
    path: "/hr-attendance",
    icon: Clock,
    description: "Navigation placeholder for future attendance and leave workflows.",
    allowedRoles: ["ceo"],
  },
  {
    key: "tasks",
    label: "Tasks",
    path: "/tasks",
    icon: CheckSquare,
    description: "Navigation placeholder for future task assignments and tracking.",
    allowedRoles: ["ceo"],
  },
  {
    key: "performance",
    label: "Performance",
    path: "/performance",
    icon: Award,
    description: "Navigation placeholder for future performance reviews and metrics.",
    allowedRoles: ["ceo"],
  },
  {
    key: "finance",
    label: "Finance",
    path: "/finance",
    icon: Wallet,
    description: "Navigation placeholder for future income, expenses, and accounting.",
    allowedRoles: ["ceo"],
  },
  {
    key: "fees",
    label: "Fee Management",
    path: "/fees",
    icon: CreditCard,
    description: "Navigation placeholder for future fee plans, billing, and receipts.",
    allowedRoles: ["ceo"],
  },
  {
    key: "reports",
    label: "Reports",
    path: "/reports",
    icon: BarChart3,
    description: "Navigation placeholder for future academic and financial reports.",
    allowedRoles: ["ceo"],
  },
  {
    key: "notifications",
    label: "Notifications",
    path: "/notifications",
    icon: Bell,
    description: "Navigation placeholder for future system alerts and reminders.",
    allowedRoles: ["ceo"],
  },
  {
    key: "settings",
    label: "Settings",
    path: "/settings",
    icon: Settings,
    description: "Navigation placeholder for future workspace and appearance preferences.",
    allowedRoles: ["ceo"],
  },
];

export function filterNavigationForRole(
  role: WaytoneAuthRole | undefined,
): NavItemConfig[] {
  if (!role) return [];
  const dashboardPath = WAYTONE_ROLE_HOME_PATH[role];

  return WAYTONE_NAV_ITEMS.reduce<NavItemConfig[]>((acc, item) => {
    if (item.allowedRoles && !item.allowedRoles.includes(role)) {
      return acc;
    }

    if (item.key === "dashboard") {
      acc.push({ ...item, path: dashboardPath });
      return acc;
    }

    if (item.children) {
      const visibleChildren = item.children.filter(
        (child) => !child.allowedRoles || child.allowedRoles.includes(role),
      );
      if (visibleChildren.length > 0) {
        acc.push({ ...item, children: visibleChildren });
      }
      return acc;
    }

    acc.push(item);
    return acc;
  }, []);
}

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
  if (pathname === "/" || pathname === "/dashboard/ceo") {
    return {
      title: pathname === "/dashboard/ceo" ? "CEO Dashboard" : "Dashboard",
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "CEO Dashboard" }],
    };
  }
  if (pathname === "/dashboard/marketing") {
    return {
      title: "Marketing Manager Dashboard",
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "Marketing Manager Dashboard" }],
    };
  }
  if (pathname === "/dashboard/counsellor") {
    return {
      title: "Counsellor Dashboard",
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "Counsellor Dashboard" }],
    };
  }
  if (pathname === "/dashboard/mentor") {
    return {
      title: "Demo Mentor Dashboard",
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "Demo Mentor Dashboard" }],
    };
  }
  if (pathname === "/admin/users") {
    return {
      title: "User Management",
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "User Management" }],
    };
  }
  if (pathname === "/unauthorized") {
    return {
      title: "Access Denied",
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "Access Denied" }],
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

  const crmSub = WAYTONE_CRM_SUBMENUS.find((sub) => sub.path === pathname);
  if (crmSub) {
    return {
      title: crmSub.label,
      breadcrumbs: [
        { label: "Waytone CRM", href: "/" },
        { label: "CRM", href: "/crm" },
        { label: crmSub.label },
      ],
      description: crmSub.description,
    };
  }

  if (pathname.startsWith("/crm/leads/")) {
    return {
      title: "Lead Details",
      breadcrumbs: [
        { label: "Waytone CRM", href: "/" },
        { label: "CRM", href: "/crm" },
        { label: "All Leads", href: "/crm/leads" },
        { label: "Lead Details" },
      ],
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
