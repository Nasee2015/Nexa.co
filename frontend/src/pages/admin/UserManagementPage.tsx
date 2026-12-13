import * as React from "react";
import { KeyRound, UserPlus } from "lucide-react";
import {
  Badge,
  Button,
  ConfirmationAlert,
  DataTable,
  EmailInputField,
  ErrorState,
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
import { invokeAdminStaffManagement } from "@/services";
import type { StaffAccountRecord, WaytoneAuthRole } from "@/types";
import { formatDateTime, formatPhoneNumber, normalizeErrorMessage, validateEmail, validateRequired } from "@/utils";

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
  const [role, setRole] = React.useState<WaytoneAuthRole>("academic_counsellor");
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const openCreateModal = () => {
    setEditingStaff(null);
    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setRole("academic_counsellor");
    setSubmitError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (staff: StaffAccountRecord) => {
    setEditingStaff(staff);
    setFullName(staff.fullName);
    setEmail(staff.email);
    setPhone(staff.phone);
    setPassword("");
    setRole(staff.role);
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
          (password.length < 8 ? "Temporary password must be at least 8 characters." : null)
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
          fullName,
          phone,
          role,
        });
        toast.success("Staff details & role updated");
      } else {
        await invokeAdminStaffManagement({
          action: "create_staff",
          companyId: workspace.companyId,
          email,
          password,
          fullName,
          phone,
          role,
        });
        toast.success("Staff account created cleanly");
      }
      setIsModalOpen(false);
      roleOps.refresh();
    } catch (e) {
      setSubmitError(normalizeErrorMessage(e));
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: DataTableColumn<StaffAccountRecord>[] = [
    {
      key: "userId",
      header: "User ID",
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.userId.slice(0, 8)}</span>,
    },
    {
      key: "fullName",
      header: "Staff Member",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.fullName}</p>
          <p className="text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    { key: "phone", header: "Phone", cell: (row) => formatPhoneNumber(row.phone) },
    { key: "role", header: "Role", cell: (row) => <Badge variant="info">{row.roleName}</Badge> },
    { key: "status", header: "Account Status", cell: (row) => <StatusBadge status={row.accountStatus} /> },
    { key: "lastLoginAt", header: "Last Login", cell: (row) => formatDateTime(row.lastLoginAt) },
    { key: "createdAt", header: "Created", cell: (row) => formatDateTime(row.createdAt) },
    {
      key: "actions",
      header: "Controls",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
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
                })
                .catch((e) => toast.error(normalizeErrorMessage(e)));
            }}
          />
          {row.email ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                if (!workspace.companyId) return;
                void invokeAdminStaffManagement({
                  action: "reset_password",
                  companyId: workspace.companyId,
                  email: row.email,
                })
                  .then(() => toast.success(`Password reset email dispatched to ${row.email}`))
                  .catch((e) => toast.error(normalizeErrorMessage(e)));
              }}
              aria-label={`Reset password for ${row.fullName}`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff User Management"
        description="CEO-only administration for creating staff accounts, assigning CRM roles, and managing account status without deleting audit history."
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "User Management" },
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
        title="Server-Side User Provisioning"
        description="Staff creation and role assignment invoke the secure `crm-admin-users` Edge Function verifying your CEO / Platform Admin identity on the server."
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

      <RecordFormModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        mode={editingStaff ? "edit" : "add"}
        title={editingStaff ? `Edit Staff — ${editingStaff.fullName}` : "Create Staff Account"}
        submitLabel={editingStaff ? "Save Staff Updates" : "Create Staff Account"}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onSubmit={() => {
          void handleSave();
        }}
      >
        <TextInputField
          id="staff-full-name"
          label="Full Name"
          required
          value={fullName}
          onChange={setFullName}
        />
        {!editingStaff ? (
          <>
            <EmailInputField
              id="staff-email"
              label="Email Address"
              required
              value={email}
              onChange={setEmail}
            />
            <TextInputField
              id="staff-password"
              label="Initial Password (min 8 chars)"
              required
              value={password}
              onChange={setPassword}
            />
          </>
        ) : null}
        <PhoneInputField
          id="staff-phone"
          label="Phone Number"
          value={phone}
          onChange={setPhone}
        />
        <SelectField
          id="staff-role"
          label="Assign Role"
          required
          value={role}
          onChange={(val) => setRole(val as WaytoneAuthRole)}
          options={[
            { value: "ceo", label: "CEO" },
            { value: "marketing_manager", label: "Marketing Manager" },
            { value: "academic_counsellor", label: "Academic Counsellor" },
            { value: "demo_mentor", label: "Demo Mentor" },
          ]}
        />
      </RecordFormModal>
    </div>
  );
};
