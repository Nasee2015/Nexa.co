import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  Cloud,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { TextInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useDocuments } from "@/hooks/use-documents"
import { useToast } from "@/hooks/use-toast"
import { formatFileSize } from "@/services/documents"
import { DocumentsSubNav } from "../components/DocumentsSubNav"

export const CompanyDriveSettingsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const {
    folders,
    getCompanyConnection,
    getCompanyStorageSummary,
    connectCompanyDrive,
    setDriveConnectionStatus,
    refreshDriveOAuthToken,
  } = useDocuments()
  const { success, error: toastError } = useToast()

  const connection = getCompanyConnection(activeCompany.id)
  const storage = getCompanyStorageSummary(activeCompany.id)
  const companyFolders = React.useMemo(
    () => folders.filter((f) => f.companyId === activeCompany.id),
    [folders, activeCompany.id]
  )

  const [emailInput, setEmailInput] = React.useState(
    () => connection?.googleAccountEmail ?? ""
  )

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const updated = connectCompanyDrive(activeCompany.id, emailInput)
      success(
        "Google Drive connected",
        `Linked ${updated.googleAccountEmail} with minimal drive.file scope.`
      )
    } catch (err) {
      toastError(
        "Connection failed",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const handleRefreshToken = () => {
    try {
      refreshDriveOAuthToken(activeCompany.id)
      success(
        "OAuth token refreshed",
        "Server-side Google access token restored to Connected."
      )
    } catch (err) {
      toastError(
        "Refresh blocked",
        err instanceof Error ? err.message : "Failed"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Company Google Drive Settings"
        description={`Independent Google Drive OAuth connection, minimal drive.file scopes, and quota diagnostics for ${activeCompany.name}. OAuth secrets & refresh tokens stay strictly server-side.`}
        breadcrumbs={[
          { label: "Documents", href: "/documents" },
          { label: "Drive Settings" },
        ]}
      />

      <DocumentsSubNav />

      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>
          <strong>OAuth Architecture Note:</strong> Refresh tokens are stored in
          server-only <code>google_drive_oauth_tokens</code> via Supabase Edge
          Function <code>google-drive-oauth</code> and proxied via{" "}
          <code>google-drive-proxy</code>. Live Google Drive file streaming
          requires configuring <code>GOOGLE_OAUTH_CLIENT_ID</code> and{" "}
          <code>GOOGLE_OAUTH_CLIENT_SECRET</code>.
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Cloud className="h-4 w-4 text-primary" />
                Google Drive Connection Status
              </CardTitle>
              <StatusBadge
                status={storage.connectionStatus}
                variant={
                  storage.connectionStatus === "Connected"
                    ? "success"
                    : "destructive"
                }
                label={storage.connectionStatus}
              />
            </div>
            <CardDescription>
              Each company binds its own Google Workspace or personal Drive
              account independently
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleConnect} className="space-y-3">
              <TextInput
                label="Company Google Account Email"
                value={emailInput || connection?.googleAccountEmail || ""}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="drive@company.com"
                required
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm">
                  Connect / Update OAuth Account
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRefreshToken}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Refresh Access Token
                </Button>
              </div>
            </form>

            {connection?.lastError && (
              <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-400">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{connection.lastError}</span>
              </div>
            )}

            <div className="space-y-2 border-t border-border pt-3 text-xs">
              <div className="font-semibold text-muted-foreground">
                Simulate Token Lifecycle States (QA Security Controls)
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDriveConnectionStatus(
                      activeCompany.id,
                      "Expired",
                      "Simulated OAuth access token expiry"
                    )
                  }
                >
                  Simulate Expired Token
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    setDriveConnectionStatus(
                      activeCompany.id,
                      "Revoked",
                      "Simulated OAuth revocation by account owner"
                    )
                  }
                >
                  <Unplug className="mr-1.5 h-3.5 w-3.5" />
                  Simulate Revoked Access
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Storage Quota & Provisioned Root Folders
            </CardTitle>
            <CardDescription>
              Company Drive IDs stored dynamically in `drive_folders`
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Used Storage</span>
                <span className="font-semibold">
                  {formatFileSize(storage.totalBytesUsed)} /{" "}
                  {formatFileSize(storage.quotaBytesTotal)} (
                  {storage.quotaUsedPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, storage.quotaUsedPct)}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                OAuth Scopes:{" "}
                <code>
                  {connection?.oauthScopes.join(", ") ??
                    "https://www.googleapis.com/auth/drive.file"}
                </code>
              </p>
            </div>

            <div className="max-h-60 space-y-1.5 overflow-y-auto text-xs">
              {companyFolders.map((fl) => (
                <div
                  key={fl.id}
                  className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                >
                  <span className="font-medium">
                    {fl.folderName}{" "}
                    <span className="text-muted-foreground">
                      ({fl.folderCategory})
                    </span>
                  </span>
                  <code className="text-[11px] text-muted-foreground">
                    {fl.googleFolderId}
                  </code>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
