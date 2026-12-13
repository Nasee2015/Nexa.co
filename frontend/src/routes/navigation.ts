import type { LucideIcon } from "lucide-react";
import {
  Award,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileUp,
  HelpCircle,
  LayoutDashboard,
  ListFilter,
  Palette,
  ShieldCheck,
  Sliders,
  TrendingUp,
  UserCircle2,
  UserPlus,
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
    description: "Leads assigned directly to the signed-in counsellor.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor"],
  },
  {
    key: "crm-followups",
    label: "Follow-ups",
    path: "/crm/follow-ups",
    icon: Clock,
    description: "Call tracking and scheduled, overdue, and completed lead follow-up calls.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor"],
  },
  {
    key: "crm-demo-bookings",
    label: "Demo Bookings",
    path: "/crm/demo-bookings",
    icon: CalendarCheck,
    description: "Scheduled and completed demo tracking records.",
    allowedRoles: ["ceo", "marketing_manager", "academic_counsellor"],
  },
  {
    key: "crm-converted-leads",
    label: "Converted Leads",
    path: "/crm/converted-leads",
    icon: CheckCircle2,
    description: "Enquiries converted into Waytone admissions.",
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
    description: "Admission and enquiry FAQs searchable across CRM staff.",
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
    description: "Waytone CRM executive overview and role-specific operational workspace.",
  },
  {
    key: "crm",
    label: "CRM",
    path: "/crm",
    icon: UserPlus,
    description: "Lead management, follow-ups, call tracking, demo tracking, FAQs, and settings.",
    children: WAYTONE_CRM_SUBMENUS,
  },
  {
    key: "user-management",
    label: "User & Role Management",
    path: "/admin/users",
    icon: ShieldCheck,
    description: "Staff management, team assignment, and CEO/Marketing Head/Counsellor/Demo Mentor roles.",
    allowedRoles: ["ceo"],
  },
  {
    key: "ceo-dashboard",
    label: "CEO Dashboard",
    path: "/dashboard/ceo",
    icon: TrendingUp,
    description: "Overall CRM reports, call counts, staff leaderboard, and management controls.",
    allowedRoles: ["ceo"],
  },
  {
    key: "marketing-dashboard",
    label: "Marketing Dashboard",
    path: "/dashboard/marketing",
    icon: BarChart3,
    description: "Sales team call analytics, lead conversion rates, and FAQ management.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "performance",
    label: "Staff Performance",
    path: "/performance",
    icon: Award,
    description: "Counsellor and Demo Mentor points, conversion metrics, and leaderboard.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "reports",
    label: "Reports",
    path: "/reports",
    icon: BarChart3,
    description: "Lead conversion, call tracking, and staff performance analytics.",
    allowedRoles: ["ceo", "marketing_manager"],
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
      breadcrumbs: [
        { label: "Waytone CRM", href: "/" },
        { label: "Marketing Manager Dashboard" },
      ],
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
      title: "User & Role Management",
      breadcrumbs: [
        { label: "Waytone CRM", href: "/" },
        { label: "User & Role Management" },
      ],
    };
  }
  if (pathname === DESIGN_SYSTEM_NAV_META.path) {
    return {
      title: DESIGN_SYSTEM_NAV_META.label,
      breadcrumbs: [
        { label: "Waytone CRM", href: "/" },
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
      breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: match.label }],
      description: match.description,
    };
  }

  return {
    title: "Page Not Found",
    breadcrumbs: [{ label: "Waytone CRM", href: "/" }, { label: "Not Found" }],
  };
}
