import type { LucideIcon } from "lucide-react";
import {
  Award,
  BarChart3,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Database,
  FileUp,
  GraduationCap,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  ListFilter,
  MessageSquarePlus,
  Palette,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCheck,
  UserCircle2,
  UserPlus,
  Users,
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
    key: "crm-students",
    label: "Students",
    path: "/crm/students",
    icon: GraduationCap,
    description:
      "Already Admission Done students, New Admission Won students, Current Students Data, and Bulk Admission upload.",
    allowedRoles: ["ceo", "marketing_manager"],
  },
  {
    key: "crm-data-sources",
    label: "Data Sources",
    path: "/crm/data-sources",
    icon: Database,
    description:
      "Control Data Source status, Lock/Unlock access, and assign specific telecallers per source.",
    allowedRoles: ["ceo"],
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
    key: "counsellor-dashboard",
    label: "Academic Counsellor Dashboard",
    path: "/dashboard/counsellor",
    icon: UserCheck,
    description: "Counsellor lead workspace, FIFO grab-10, follow-ups, demo scheduling, and admissions.",
    allowedRoles: ["ceo"],
  },
  {
    key: "mentor-dashboard",
    label: "Demo Mentor Dashboard",
    path: "/dashboard/mentor",
    icon: GraduationCap,
    description: "Assigned demo sessions, demo schedule, mentor feedback reports, and conversion points.",
    allowedRoles: ["ceo"],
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

export const MARKETING_HEAD_NAV_ITEMS: NavItemConfig[] = [
  {
    key: "mh-dashboard",
    label: "Dashboard",
    path: "/dashboard/marketing",
    icon: LayoutDashboard,
    description: "Marketing Head overview cards, date filters, and team snapshot.",
  },
  {
    key: "mh-team",
    label: "Team Management",
    path: "/marketing/team",
    icon: Users,
    description: "Sales team counsellors assigned to Marketing Head.",
  },
  {
    key: "mh-leads",
    label: "CRM Leads",
    path: "/marketing/leads",
    icon: ListFilter,
    description: "Add and monitor enquiries within your sales team.",
  },
  {
    key: "mh-students",
    label: "Students",
    path: "/crm/students",
    icon: GraduationCap,
    description:
      "Already Admission Done, New Admission Won, and Current Students Data with bulk upload verification.",
  },
  {
    key: "mh-lead-assignment",
    label: "Lead Assignment",
    path: "/marketing/lead-assignment",
    icon: UserCheck,
    description: "Assign one lead to primary and supporting counsellors.",
  },
  {
    key: "mh-work-assignment",
    label: "Work Assignment",
    path: "/marketing/work-assignments",
    icon: ClipboardList,
    description: "Create, assign, and review tasks for counsellors.",
  },
  {
    key: "mh-calls",
    label: "Call Tracking",
    path: "/marketing/calls",
    icon: PhoneCall,
    description: "Team call volume, connected outcomes, and call logs.",
  },
  {
    key: "mh-followups",
    label: "Follow-ups",
    path: "/marketing/follow-ups",
    icon: Clock,
    description: "Pending, scheduled, and completed follow-ups.",
  },
  {
    key: "mh-reports",
    label: "Performance Reports",
    path: "/marketing/reports",
    icon: TrendingUp,
    description: "Daily, weekly, and monthly call and conversion analytics.",
  },
  {
    key: "mh-comparison",
    label: "Staff Comparison",
    path: "/marketing/staff-comparison",
    icon: BarChart3,
    description: "Compare counsellors across leads, calls, demos, and conversions.",
  },
  {
    key: "mh-leaderboard",
    label: "Points & Leaderboard",
    path: "/marketing/leaderboard",
    icon: Award,
    description: "Team points ranking and counsellor performance scores.",
  },
  {
    key: "mh-faqs",
    label: "FAQ Management",
    path: "/crm/faqs",
    icon: HelpCircle,
    description: "Create, edit, search, categorize, and toggle CRM FAQs.",
  },
  {
    key: "mh-profile",
    label: "My Profile",
    path: "/marketing/profile",
    icon: UserCircle2,
    description: "Authenticated account details and role boundaries.",
  },
];

export const DEMO_MENTOR_NAV_ITEMS: NavItemConfig[] = [
  {
    key: "dm-dashboard",
    label: "Dashboard",
    path: "/dashboard/mentor",
    icon: LayoutDashboard,
    description: "Demo Mentor KPI overview, today's sessions, and +10 points summary.",
  },
  {
    key: "dm-students",
    label: "My Demo Students",
    path: "/mentor/demos",
    icon: GraduationCap,
    description: "Assigned demo students, parent contact info, and session actions.",
  },
  {
    key: "dm-grab-demos",
    label: "Grab Demo Students",
    path: "/mentor/grab-demos",
    icon: Sparkles,
    description: "Grab unassigned Demo Booked students directly into your demo schedule.",
  },
  {
    key: "dm-student-status",
    label: "Demo Students Status",
    path: "/mentor/student-status",
    icon: UserCheck,
    description: "See who took admission, did not take admission, or is pending — and what happened.",
  },
  {
    key: "dm-schedule",
    label: "Demo Schedule",
    path: "/mentor/schedule",
    icon: Calendar,
    description: "Today's, upcoming, completed, rescheduled, and cancelled demo sessions.",
  },
  {
    key: "dm-reports",
    label: "Demo Reports",
    path: "/mentor/reports",
    icon: ClipboardCheck,
    description: "Submit and update structured 10-field evaluation reports.",
  },
  {
    key: "dm-performance",
    label: "My Performance",
    path: "/mentor/performance",
    icon: TrendingUp,
    description: "Completed demos, report coverage, and admission conversion rate.",
  },
  {
    key: "dm-points",
    label: "My Points",
    path: "/mentor/points",
    icon: Award,
    description: "Today's, weekly, monthly, and total +10 Demo Mentor points.",
  },
  {
    key: "dm-profile",
    label: "My Profile",
    path: "/mentor/profile",
    icon: UserCircle2,
    description: "Verified Demo Mentor identity and access boundaries.",
  },
];

export const COUNSELLOR_NAV_ITEMS: NavItemConfig[] = [
  {
    key: "ac-dashboard",
    label: "Dashboard",
    path: "/dashboard/counsellor",
    icon: LayoutDashboard,
    description: "Personalized Academic Counsellor KPI cards and daily overview.",
  },
  {
    key: "ac-my-leads",
    label: "My Leads",
    path: "/counsellor/my-leads",
    icon: Users,
    description: "Manage assigned enquiries, statuses, priorities, and follow-ups.",
  },
  {
    key: "ac-grab-leads",
    label: "Grab Next 10 Leads",
    path: "/counsellor/grab-leads",
    icon: Sparkles,
    description: "Preview and atomically grab the next 10 unassigned leads (FIFO).",
  },
  {
    key: "ac-available-leads",
    label: "Available Leads",
    path: "/counsellor/available-leads",
    icon: ListFilter,
    description: "Browse unassigned eligible leads and individually self-assign.",
  },
  {
    key: "ac-add-lead",
    label: "Add Lead",
    path: "/counsellor/add-lead",
    icon: Plus,
    description: "Create a new enquiry assigned directly to your workspace.",
  },
  {
    key: "ac-to-call",
    label: "To Call",
    path: "/counsellor/to-call",
    icon: PhoneCall,
    description: "Prioritized lead call queue with call reporting and follow-up scheduling.",
  },
  {
    key: "ac-followups",
    label: "Follow-ups",
    path: "/counsellor/follow-ups",
    icon: Clock,
    description: "Scheduled, completed (+2 pts), and pending callback follow-ups.",
  },
  {
    key: "ac-vacation",
    label: "Vacation Data",
    path: "/counsellor/vacation",
    icon: Calendar,
    description: "Leads parked for vacation or 3+ months later (removed from Processing Leads).",
  },
  {
    key: "ac-demos",
    label: "Demo Bookings",
    path: "/counsellor/demos",
    icon: CalendarCheck,
    description: "Scheduled demos and completed demos returned with mentor feedback.",
  },
  {
    key: "ac-admissions",
    label: "Admission Won",
    path: "/counsellor/admissions",
    icon: CheckCircle2,
    description: "Confirmed admissions with package, paid amount, and balance due.",
  },
  {
    key: "ac-reports",
    label: "My Reports",
    path: "/counsellor/reports",
    icon: BarChart3,
    description: "Date-filtered personal call, demo, and conversion reports with CSV/Excel export.",
  },
  {
    key: "ac-points",
    label: "My Points",
    path: "/counsellor/points",
    icon: Award,
    description: "Today's, weekly, monthly, total points, and point ledger.",
  },
  {
    key: "ac-revenue",
    label: "Revenue Details",
    path: "/counsellor/revenue",
    icon: IndianRupee,
    description: "Month-based Call Connect (2 pts/call) and 10% Admission Paid Fees commission details.",
  },
  {
    key: "ac-scoreboard",
    label: "Scoreboard",
    path: "/counsellor/scoreboard",
    icon: Trophy,
    description: "Authorized sales team ranking and leaderboard.",
  },
  {
    key: "ac-faq-search",
    label: "FAQ Search",
    path: "/counsellor/faq-search",
    icon: Search,
    description: "Search active course, fee, schedule, and admission FAQs.",
  },
  {
    key: "ac-ask-question",
    label: "Ask a Question",
    path: "/counsellor/ask-question",
    icon: MessageSquarePlus,
    description: "Submit missing FAQ questions to Marketing Head and track responses.",
  },
  {
    key: "ac-profile",
    label: "My Profile",
    path: "/counsellor/profile",
    icon: UserCircle2,
    description: "Verified Academic Counsellor account and access scope.",
  },
];

export function filterNavigationForRole(
  role: WaytoneAuthRole | undefined,
): NavItemConfig[] {
  if (!role) return [];
  if (role === "marketing_manager") {
    return MARKETING_HEAD_NAV_ITEMS;
  }
  if (role === "demo_mentor") {
    return DEMO_MENTOR_NAV_ITEMS;
  }
  if (role === "academic_counsellor") {
    return COUNSELLOR_NAV_ITEMS;
  }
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
  if (pathname === "/ceo/lead-status") {
    return {
      title: "Lead Status Breakdown",
      breadcrumbs: [
        { label: "CEO Dashboard", href: "/dashboard/ceo" },
        { label: "Lead Status Breakdown" },
      ],
    };
  }
  if (pathname === "/ceo/delete-approvals") {
    return {
      title: "Lead Deletion Approvals",
      breadcrumbs: [
        { label: "CEO Dashboard", href: "/dashboard/ceo" },
        { label: "Deletion Approvals" },
      ],
    };
  }
  if (pathname === "/ceo/audit-ledger") {
    return {
      title: "Audit Point Ledger",
      breadcrumbs: [
        { label: "CEO Dashboard", href: "/dashboard/ceo" },
        { label: "Audit Point Ledger" },
      ],
    };
  }
  if (pathname === "/ceo/activity-history") {
    return {
      title: "Complete CRM Activity History",
      breadcrumbs: [
        { label: "CEO Dashboard", href: "/dashboard/ceo" },
        { label: "Activity History" },
      ],
    };
  }
  if (pathname === "/dashboard/marketing") {
    return {
      title: "Marketing Head Dashboard",
      breadcrumbs: [
        { label: "Waytone CRM", href: "/dashboard/marketing" },
        { label: "Dashboard" },
      ],
    };
  }
  if (pathname === "/marketing/activity-graph") {
    return {
      title: "Marketing Activity Graph",
      breadcrumbs: [
        { label: "Marketing Head", href: "/dashboard/marketing" },
        { label: "Marketing Activity Graph" },
      ],
    };
  }
  const mhMatch = MARKETING_HEAD_NAV_ITEMS.find((item) => item.path === pathname);
  if (mhMatch) {
    return {
      title: mhMatch.label,
      breadcrumbs: [
        { label: "Marketing Head", href: "/dashboard/marketing" },
        { label: mhMatch.label },
      ],
      description: mhMatch.description,
    };
  }
  if (pathname === "/dashboard/counsellor") {
    return {
      title: "Academic Counsellor Dashboard",
      breadcrumbs: [
        { label: "Academic Counsellor", href: "/dashboard/counsellor" },
        { label: "Dashboard" },
      ],
    };
  }
  const acMatch = COUNSELLOR_NAV_ITEMS.find((item) => item.path === pathname);
  if (acMatch) {
    return {
      title: acMatch.label,
      breadcrumbs: [
        { label: "Academic Counsellor", href: "/dashboard/counsellor" },
        { label: acMatch.label },
      ],
      description: acMatch.description,
    };
  }
  if (pathname === "/dashboard/mentor") {
    return {
      title: "Demo Mentor Dashboard",
      breadcrumbs: [{ label: "Demo Mentor", href: "/dashboard/mentor" }, { label: "Dashboard" }],
    };
  }
  const dmMatch = DEMO_MENTOR_NAV_ITEMS.find((item) => item.path === pathname);
  if (dmMatch) {
    return {
      title: dmMatch.label,
      breadcrumbs: [
        { label: "Demo Mentor", href: "/dashboard/mentor" },
        { label: dmMatch.label },
      ],
      description: dmMatch.description,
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
