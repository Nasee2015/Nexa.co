import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Lock, ShieldCheck } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { CheckboxInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { NOTIFICATION_EVENT_CATALOG } from "@/config/notifications-demo"
import { useNotifications } from "@/hooks/use-notifications"
import { useToast } from "@/hooks/use-toast"
import type {
  NotificationCategory,
  NotificationEventType,
} from "@/types/notifications"
import { NotificationSubNav } from "../components/NotificationSubNav"

const CATEGORY_ORDER: NotificationCategory[] = [
  "CRM",
  "Projects & Tasks",
  "Performance",
  "HR",
  "Finance",
  "Platform",
]

export const NotificationPreferencesPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { preferences, togglePreference } = useNotifications()
  const { success, error: toastError } = useToast()

  const companyPrefs = React.useMemo(
    () => preferences.filter((p) => p.companyId === activeCompany.id),
    [preferences, activeCompany.id]
  )

  const handleToggle = (type: NotificationEventType, checked: boolean) => {
    try {
      togglePreference(activeCompany.id, type, checked)
      success(
        "Preference updated",
        `In-app alert ${checked ? "enabled" : "muted"} for ${type}.`
      )
    } catch (err) {
      toastError(
        "Policy lock enforced",
        err instanceof Error ? err.message : "Cannot disable mandatory alert"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Notification Preferences"
        description={`Control eligible in-app notifications for ${activeCompany.name}. Mandatory security, approval, and escalation alerts are policy-locked.`}
        breadcrumbs={[
          { label: "Notifications", href: "/notifications" },
          { label: "Preferences" },
        ]}
      />

      <NotificationSubNav />

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 text-primary" />
        <span>
          Active Channel: <strong>In-App Notifications</strong>. Architecture is
          extensible for future Email/WhatsApp providers (not enabled in this
          phase).
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {CATEGORY_ORDER.map((category) => {
          const items = NOTIFICATION_EVENT_CATALOG.filter(
            (i) => i.category === category
          )
          return (
            <Card key={category}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{category}</CardTitle>
                <CardDescription>
                  {items.length} event notification rule(s)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {items.map((item) => {
                  const pref = companyPrefs.find(
                    (p) => p.notificationType === item.type
                  )
                  const isLocked =
                    pref?.isLockedByPolicy ?? item.isMandatoryPolicy
                  const isEnabled = pref?.isEnabled ?? true

                  return (
                    <div
                      key={item.type}
                      className="flex items-start justify-between gap-3 rounded-md border border-border p-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">
                            {item.label}
                          </span>
                          {isLocked && (
                            <StatusBadge
                              status="Locked"
                              variant="warning"
                              label="Mandatory Policy"
                              showDot={false}
                            />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 pt-0.5">
                        {isLocked && (
                          <Lock
                            className="h-3.5 w-3.5 text-amber-600"
                            aria-label="Policy locked"
                          />
                        )}
                        <CheckboxInput
                          label={isEnabled ? "On" : "Muted"}
                          checked={isEnabled}
                          disabled={isLocked}
                          onChange={(e) =>
                            handleToggle(item.type, e.target.checked)
                          }
                        />
                      </div>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
