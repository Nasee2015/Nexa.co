import * as React from "react";
import { Eye, EyeOff, History, KeyRound, LayoutDashboard, Mail, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationAlert,
  DataTable,
  EmailInputField,
  ErrorState,
  FormSection,
  Input,
  Label,
  LoadingState,
  PageHeader,
  PhoneInputField,
  RecordFormModal,
  SelectField,
  StatusBadge,
  Switch,
  TextInputField,
  type DataTableColumn,
} from "@/components";
import { toast, useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  fetchStaffAccountAuditLogs,
  invokeAdminStaffManagement,
} from "@/services";
import type {
  StaffAccountAuditRecord,
  StaffAccountRecord,
  WaytoneAuthRole,
} from "@/types";
import {
  formatDateTime,
  formatPhoneNumber,
  normalizeErrorMessage,
  resolveStaffDashboardPath,
  validateEmail,
  validateRequired,
} from "@/utils";

const CREATABLE_STAFF_ROLES: Array<{ value: WaytoneAuthRole; label: string }> = [
  { value: "marketing_manager", label: "Marketing Head" },
  { value: "academic_counsellor", label: "Academic Counsellor" },
  { value: "demo_mentor", label: "Demo Mentor" },
];

export const UserManagementPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editingStaff, setEditingStaff] = React.useState<StaffAccountRecord | null>(null);
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [role, setRole] = React.useState<WaytoneAuthRole>("academic_counsellor");
  const [teamName, setTeamName] = React.useState("");
  const [reportingManagerId, setReportingManagerId] = React.useState("");
  const [accountStatus, setAccountStatus] = React.useState<"active" | "inactive">("active");
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [passwordModalStaff, setPasswordModalStaff] = React.useState<StaffAccountRecord | null>(
    null,
  );
  const [newStaffPassword, setNewStaffPassword] = React.useState("");
  const [confirmStaffPassword, setConfirmStaffPassword] = React.useState("");
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [pwSaving, setPwSaving] = React.useState(false);

  const [auditLogs, setAuditLogs] = React.useState<StaffAccountAuditRecord[]>([]);
  const [auditRefreshToken, setAuditRefreshToken] = React.useState(0);

  React.useEffect(() => {
    if (!workspace.companyId) return;
    let cancelled = false;
    void fetchStaffAccountAuditLogs(workspace.companyId, roleOps.staffDirectory).then((logs) => {
      if (!cancelled) {
        setAuditLogs(logs);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [auditRefreshToken, roleOps.staffDirectory, workspace.companyId]);

  const reportingManagerOptions = React.useMemo(() => {
    return roleOps.staffDirectory
      .filter(
        (s) =>
          s.accountStatus === "active" &&
          (s.role === "ceo" || s.role === "marketing_manager") &&
          s.userId !== editingStaff?.userId,
      )
      .map((s) => ({
        value: s.userId,
        label: `${s.fullName} (${s.role === "marketing_manager" ? "Marketing Head" : s.roleName})`,
      }));
  }, [editingStaff?.userId, roleOps.staffDirectory]);

  const openCreateModal = () => {
    setEditingStaff(null);
    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setRole("academic_counsellor");
    setTeamName("");
    setReportingManagerId("");
    setAccountStatus("active");
    setSubmitError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (staff: StaffAccountRecord) => {
    setEditingStaff(staff);
    setFullName(staff.fullName);
    setEmail(staff.email);
    setPhone(staff.phone);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setRole(staff.role);
    setTeamName(staff.teamName);
    setReportingManagerId(staff.reportingManagerId ?? "");
    setAccountStatus(staff.accountStatus === "inactive" ? "inactive" : "active");
    setSubmitError(null);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (isSubmitting) return;
    const err =
      validateRequired("Full Name")(fullName) ||
      (!editingStaff
        ? validateRequired("Email")(email) ||
          validateEmail("Email")(email) ||
          (password.length < 8 ? "Password must be at least 8 characters long." : null) ||
          (password !== confirmPassword ? "Password and Confirm Password do not match." : null)
        : null);

    if (err) {
      setSubmitError(err);
      return;
    }

    if (!workspace.companyId) {
      setSubmitError("Company database workspace is not connected.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      if (editingStaff) {
        await invokeAdminStaffManagement({
          action: "update_staff",
          companyId: workspace.companyId,
          userId: editingStaff.userId,
          fullName: fullName.trim(),
          phone: phone.trim(),
          role,
          teamName: teamName.trim(),
          reportingManagerId: reportingManagerId || null,
          accountStatus,
        });
        toast.success("Staff profile, role, and team assignment updated");
      } else {
        await invokeAdminStaffManagement({
          action: "create_staff",
          companyId: workspace.companyId,
          email: email.trim().toLowerCase(),
          password,
          fullName: fullName.trim(),
          phone: phone.trim(),
          role,
          teamName: teamName.trim(),
          reportingManagerId: reportingManagerId || null,
          accountStatus,
        });
        toast.success(
          `Staff login created cleanly for ${fullName.trim()} (${accountStatus === "active" ? "Active" : "Inactive"}).`,
        );
      }
      setIsModalOpen(false);
      roleOps.refresh();
      setAuditRefreshToken((t) => t + 1);
    } catch (e) {
      setSubmitError(normalizeErrorMessage(e));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetStaffPassword = async () => {
    if (pwSaving || !passwordModalStaff || !workspace.companyId) return;
    if (newStaffPassword.length < 8) {
      setPwError("New password must be at least 8 characters long.");
      return;
    }
    if (newStaffPassword !== confirmStaffPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }

    setPwSaving(true);
    setPwError(null);
    try {
      await invokeAdminStaffManagement({
        action: "set_password",
        companyId: workspace.companyId,
        userId: passwordModalStaff.userId,
        password: newStaffPassword,
      });
      toast.success(`Password updated cleanly for ${passwordModalStaff.fullName}`);
      setPasswordModalStaff(null);
      setNewStaffPassword("");
      setConfirmStaffPassword("");
      setAuditRefreshToken((t) => t + 1);
    } catch (e) {
      setPwError(normalizeErrorMessage(e));
    } finally {
      setPwSaving(false);
    }
  };

  const columns: DataTableColumn<StaffAccountRecord>[] = [
    {
      key: "fullName",
      header: "Staff Member",
      cell: (row) => {
        const dashPath = resolveStaffDashboardPath(row.role, row.userId);
        return (
          <div>
            <Link
              to={dashPath}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              title={`Open ${row.fullName}'s dashboard`}
            >
              {row.fullName}
            </Link>
            <p className="text-xs text-muted-foreground">
              {row.email || row.userId.slice(0, 8)} ·{" "}
              <Link to={dashPath} className="text-primary hover:underline">
                Click to view dashboard
              </Link>
            </p>
          </div>
        );
      },
    },
    { key: "phone", header: "Mobile", cell: (row) => formatPhoneNumber(row.phone) },
    {
      key: "role",
      header: "Role",
      cell: (row) => (
        <Badge variant="info">
          {row.role === "marketing_manager" ? "Marketing Head" : row.roleName}
        </Badge>
      ),
    },
    {
      key: "team",
      header: "Team & Reporting Manager",
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">{row.teamName || "Unassigned Team"}</p>
          <p className="text-muted-foreground">Reports to: {row.reportingManagerName}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Account Status",
      cell: (row) => <StatusBadge status={row.accountStatus} />,
    },
    {
      key: "lastLoginAt",
      header: "Last Login",
      cell: (row) => formatDateTime(row.lastLoginAt),
    },
    {
      key: "actions",
      header: "Controls",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild type="button" size="sm" variant="outline" className="gap-1">
            <Link to={resolveStaffDashboardPath(row.role, row.userId)}>
              <LayoutDashboard className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Dashboard View
            </Link>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => openEditModal(row)}>
            Edit
          </Button>
          <Switch
            checked={row.accountStatus === "active"}
            disabled={row.userId === session?.userId}
            aria-label={`Toggle account ${row.fullName}`}
            onCheckedChange={(checked) => {
              if (!workspace.companyId) return;
              void invokeAdminStaffManagement({
                action: "toggle_status",
                companyId: workspace.companyId,
                userId: row.userId,
                isActive: checked,
              })
                .then(() => {
                  toast.success(`Account ${checked ? "activated" : "deactivated"}`);
                  roleOps.refresh();
                  setAuditRefreshToken((t) => t + 1);
                })
                .catch((e) => toast.error(normalizeErrorMessage(e)));
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setPasswordModalStaff(row);
              setNewStaffPassword("");
              setConfirmStaffPassword("");
              setPwError(null);
            }}
            aria-label={`Reset or set password for ${row.fullName}`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  const auditColumns: DataTableColumn<StaffAccountAuditRecord>[] = [
    {
      key: "action",
      header: "Event",
      cell: (row) => <Badge variant="outline">{row.action.replaceAll("_", " ")}</Badge>,
    },
    {
      key: "target",
      header: "Target Account",
      cell: (row) => <span className="font-medium text-foreground">{row.targetUserName}</span>,
    },
    {
      key: "actor",
      header: "Performed By",
      cell: (row) => row.actorName,
    },
    {
      key: "createdAt",
      header: "Timestamp",
      cell: (row) => formatDateTime(row.createdAt),
    },
  ];

  const roleOptions =
    editingStaff?.role === "ceo"
      ? [{ value: "ceo" as WaytoneAuthRole, label: "CEO" }, ...CREATABLE_STAFF_ROLES]
      : CREATABLE_STAFF_ROLES;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Accounts & Role Management"
        description="CEO-only administration for creating staff logins, assigning Waytone CRM roles and teams, toggling active status, and auditing account actions."
        breadcrumbs={[
          { label: "Waytone CRM", href: "/" },
          { label: "User & Role Management" },
        ]}
        actions={
          <Button type="button" size="sm" onClick={openCreateModal} className="gap-1.5">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Create Staff Account
          </Button>
        }
      />

      <ConfirmationAlert
        tone="info"
        title="Secure Server-Side Provisioning & Atomic Rollback"
        description="Staff creation runs exclusively through the `crm-admin-users` Supabase Edge Function. If profile or role assignment fails, the Auth user is rolled back cleanly."
      />

      {roleOps.error ? <ErrorState description={roleOps.error} onRetry={roleOps.refresh} /> : null}
      {roleOps.isLoading ? <LoadingState rows={4} /> : null}

      {!roleOps.isLoading && !roleOps.error ? (
        <DataTable
          data={roleOps.staffDirectory}
          columns={columns}
          getRowKey={(r) => r.membershipId}
          pageSize={10}
          emptyTitle="No Staff Members Loaded"
          emptyDescription="Authorized staff memberships appear here once database tables are active."
        />
      ) : null}

      <Card className="border-border bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" aria-hidden="true" />
            Staff Account Audit Trail
          </CardTitle>
          <CardDescription>
            Immutable creation, role update, status toggle, and password reset events (passwords are never logged).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            data={auditLogs}
            columns={auditColumns}
            getRowKey={(r) => r.id}
            pageSize={6}
            emptyTitle="No Account Audit Events Yet"
            emptyDescription="Staff account creations, updates, and status changes appear here."
          />
        </CardContent>
      </Card>

      <RecordFormModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        mode={editingStaff ? "edit" : "add"}
        title={editingStaff ? `Edit Staff — ${editingStaff.fullName}` : "Create Staff Login"}
        description="Creates or updates a Supabase Auth account, Waytone profile, role assignment, team, and reporting hierarchy."
        submitLabel={editingStaff ? "Save Staff Updates" : "Create Staff Account"}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        sizeClassName="sm:max-w-2xl"
        onSubmit={() => {
          void handleSave();
        }}
      >
        <FormSection title="Staff Identity & Contact" columns={2}>
          <TextInputField
            id="staff-full-name"
            label="Full Name"
            required
            value={fullName}
            onChange={setFullName}
            placeholder="e.g., Rahul Nair"
          />
          <PhoneInputField
            id="staff-phone"
            label="Mobile Number"
            value={phone}
            onChange={setPhone}
            placeholder="10-digit mobile number"
          />
          {!editingStaff ? (
            <EmailInputField
              id="staff-email"
              label="Email Address"
              required
              value={email}
              onChange={setEmail}
              placeholder="staff@waytone.org"
            />
          ) : (
            <EmailInputField
              id="staff-email-readonly"
              label="Registered Email"
              value={email}
              onChange={setEmail}
              disabled
            />
          )}
          <SelectField
            id="staff-status"
            label="Account Status"
            required
            value={accountStatus}
            onChange={(val) => setAccountStatus(val === "inactive" ? "inactive" : "active")}
            disabled={editingStaff?.userId === session?.userId}
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive (Blocked)" },
            ]}
          />
        </FormSection>

        {!editingStaff ? (
          <FormSection title="Initial Login Credentials" columns={2}>
            <div className="space-y-1.5">
              <Label htmlFor="staff-password">
                Password <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="staff-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="pr-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staff-confirm-password">
                Confirm Password <span className="text-destructive">*</span>
              </Label>
              <Input
                id="staff-confirm-password"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
              />
            </div>
          </FormSection>
        ) : null}

        <FormSection title="Role, Team & Reporting Structure" columns={2}>
          <SelectField
            id="staff-role"
            label="Role"
            required
            value={role}
            onChange={(val) => setRole(val as WaytoneAuthRole)}
            disabled={editingStaff?.role === "ceo"}
            options={roleOptions}
          />
          <TextInputField
            id="staff-team-name"
            label="Team"
            value={teamName}
            onChange={setTeamName}
            placeholder="e.g., Admissions Team A, Demo Faculty"
          />
          <SelectField
            id="staff-reporting-manager"
            label="Reporting Manager"
            value={reportingManagerId}
            onChange={setReportingManagerId}
            placeholder="None (Reports directly / Unassigned)"
            options={reportingManagerOptions}
          />
        </FormSection>
      </RecordFormModal>

      <RecordFormModal
        open={Boolean(passwordModalStaff)}
        onOpenChange={(open) => {
          if (!open) setPasswordModalStaff(null);
        }}
        mode="edit"
        title={`Reset Password — ${passwordModalStaff?.fullName ?? ""}`}
        description="Assign a new login password directly or send a Supabase recovery email link."
        submitLabel="Update Password"
        isSubmitting={pwSaving}
        errorMessage={pwError}
        onSubmit={() => {
          void handleSetStaffPassword();
        }}
      >
        <FormSection title="Set New Staff Password" columns={2}>
          <div className="space-y-1.5">
            <Label htmlFor="reset-staff-pw">New Password</Label>
            <Input
              id="reset-staff-pw"
              type="password"
              value={newStaffPassword}
              onChange={(e) => setNewStaffPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reset-staff-pw-confirm">Confirm Password</Label>
            <Input
              id="reset-staff-pw-confirm"
              type="password"
              value={confirmStaffPassword}
              onChange={(e) => setConfirmStaffPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
        </FormSection>

        {passwordModalStaff?.email ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/50 p-3 text-xs">
            <span className="text-muted-foreground">
              Prefer user self-service? Dispatch a password reset email to{" "}
              <strong className="text-foreground">{passwordModalStaff.email}</strong>.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!workspace.companyId}
              onClick={() => {
                if (!workspace.companyId || !passwordModalStaff.email) return;
                void invokeAdminStaffManagement({
                  action: "reset_password",
                  companyId: workspace.companyId,
                  userId: passwordModalStaff.userId,
                  email: passwordModalStaff.email,
                  redirectTo: `${window.location.origin}/reset-password`,
                })
                  .then(() => {
                    toast.success(`Reset email sent to ${passwordModalStaff.email}`);
                    setAuditRefreshToken((t) => t + 1);
                  })
                  .catch((e) => toast.error(normalizeErrorMessage(e)));
              }}
              className="gap-1.5"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Send Reset Email
            </Button>
          </div>
        ) : null}
      </RecordFormModal>
    </div>
  );
};
