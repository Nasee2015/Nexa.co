import * as React from "react";
import {
  Bug,
  Lightbulb,
  MessageCircle,
  RefreshCw,
  Send,
  UserCheck,
  X,
} from "lucide-react";
import { Badge, Button, Input, Textarea } from "@/components";
import { toast, useAuth } from "@/hooks";
import {
  fetchTeamChatMessages,
  sendTeamChatMessage,
  updateTeamChatMessageStatus,
} from "@/services";
import type { TeamChatMessageRecord, TeamChatMessageType, TeamChatStatus } from "@/types";
import { cn, formatDateTime, normalizeErrorMessage } from "@/utils";

export interface TeamChatWidgetProps {
  readonly isSidebarCollapsed?: boolean;
}

const ROLE_DISPLAY_LABEL: Record<string, string> = {
  ceo: "CEO",
  marketing_manager: "Marketing Head",
  academic_counsellor: "Academic Counsellor",
  demo_mentor: "Demo Mentor",
};

const NEXT_STATUS_CYCLE: Record<TeamChatStatus, TeamChatStatus> = {
  Open: "In Review",
  "In Review": "Resolved",
  Resolved: "Open",
};

export const TeamChatWidget: React.FC<TeamChatWidgetProps> = ({
  isSidebarCollapsed = false,
}) => {
  const { session } = useAuth();
  const [isOpen, setIsOpen] = React.useState(false);
  const [selectedType, setSelectedType] = React.useState<TeamChatMessageType>("report_issue");
  const [customStaffName, setCustomStaffName] = React.useState<string | null>(null);
  const [messageText, setMessageText] = React.useState("");
  const [messages, setMessages] = React.useState<TeamChatMessageRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const feedEndRef = React.useRef<HTMLDivElement | null>(null);

  const companyId = session?.companyId ?? null;
  const staffNameInput = customStaffName ?? session?.fullName ?? "Staff";
  const canUpdateStatus =
    session?.role === "ceo" || session?.role === "marketing_manager";

  const loadMessages = React.useCallback(async () => {
    if (!companyId) return;
    setIsLoading(true);
    try {
      const rows = await fetchTeamChatMessages(companyId, 60);
      setMessages(rows);
    } catch {
      // Non-fatal while DB migration is syncing
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  React.useEffect(() => {
    if (!isOpen || !companyId) return;
    let cancelled = false;
    fetchTeamChatMessages(companyId, 60)
      .then((rows) => {
        if (!cancelled) {
          setMessages(rows);
        }
      })
      .catch(() => {
        // Non-fatal while DB migration is syncing
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, isOpen]);

  React.useEffect(() => {
    if (isOpen && feedEndRef.current) {
      feedEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, messages.length]);

  if (!session) {
    return null;
  }

  const leftOffsetClass = isSidebarCollapsed ? "lg:left-[88px]" : "lg:left-[268px]";

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSending || !companyId) return;
    const trimmed = messageText.trim();
    if (!trimmed) {
      toast.error(
        selectedType === "report_issue"
          ? "Please describe the issue before sending."
          : "Please describe your feature request before sending.",
      );
      return;
    }

    setIsSending(true);
    try {
      const created = await sendTeamChatMessage({
        companyId,
        senderName: staffNameInput.trim() || session.fullName,
        senderRole: session.role,
        messageType: selectedType,
        messageText: trimmed,
      });
      setMessages((prev) => [...prev, created]);
      setMessageText("");
      toast.success(
        selectedType === "report_issue"
          ? "Issue reported to team."
          : "Feature request sent to team.",
      );
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setIsSending(false);
    }
  };

  const handleCycleStatus = async (msg: TeamChatMessageRecord) => {
    if (!canUpdateStatus || !companyId || updatingId) return;
    const nextStatus = NEXT_STATUS_CYCLE[msg.status];
    setUpdatingId(msg.id);
    try {
      const updated = await updateTeamChatMessageStatus({
        companyId,
        messageId: msg.id,
        status: nextStatus,
      });
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      toast.success(`Status updated to ${nextStatus}`);
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className={cn("fixed bottom-4 left-4 z-40", leftOffsetClass)}>
      {isOpen ? (
        <section
          aria-label="Chat With Team"
          className="mb-2 flex w-[min(92vw,368px)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 bg-primary px-3.5 py-2.5 text-primary-foreground">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-bold leading-tight">Chat With Team</h2>
              </div>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-primary-foreground/85">
                <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {session.fullName} · {session.roleLabel}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Refresh team chat"
                onClick={() => void loadMessages()}
                disabled={isLoading}
                className="rounded-md p-1 text-primary-foreground/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isLoading && "animate-spin")}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                aria-label="Close Chat With Team"
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1 text-primary-foreground/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Staff Name + Option 1 / Option 2 Switcher */}
          <div className="space-y-2 border-b border-border bg-secondary/40 px-3 py-2">
            <div className="flex items-center gap-2">
              <label
                htmlFor="team-chat-staff-name"
                className="shrink-0 text-[11px] font-semibold text-muted-foreground"
              >
                Name of Staff
              </label>
              <Input
                id="team-chat-staff-name"
                value={staffNameInput}
                onChange={(e) => setCustomStaffName(e.target.value)}
                placeholder="Your staff name"
                className="h-7 bg-white text-xs font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedType("report_issue")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors",
                  selectedType === "report_issue"
                    ? "border-red-500 bg-red-50 text-red-700 shadow-2xs"
                    : "border-border bg-white text-foreground hover:bg-secondary",
                )}
              >
                <Bug className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Report a Issue</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedType("request_feature")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors",
                  selectedType === "request_feature"
                    ? "border-primary bg-blue-50 text-primary shadow-2xs"
                    : "border-border bg-white text-foreground hover:bg-secondary",
                )}
              >
                <Lightbulb className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Request a Feature</span>
              </button>
            </div>
          </div>

          {/* Messages Feed */}
          <div className="max-h-60 min-h-[150px] space-y-2 overflow-y-auto bg-background/70 p-3">
            {messages.length === 0 ? (
              <div className="flex h-32 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-white/80 px-3 text-center">
                <p className="text-xs font-semibold text-foreground">
                  No team messages yet
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Choose Option 1 (Report a Issue) or Option 2 (Request a Feature) below and send it to your team.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isIssue = msg.messageType === "report_issue";
                const roleLabel =
                  ROLE_DISPLAY_LABEL[msg.senderRole] ?? (msg.senderRole || "Staff");
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-xs",
                      isIssue
                        ? "border-red-200/90 bg-red-50/50"
                        : "border-blue-200/90 bg-blue-50/50",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-bold text-foreground">
                          {msg.senderName}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          · {roleLabel}
                        </span>
                      </div>
                      <Badge
                        variant={isIssue ? "destructive" : "info"}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {isIssue ? "Report Issue" : "Feature Request"}
                      </Badge>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-snug text-slate-800">
                      {msg.messageText}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                      <span>{formatDateTime(msg.createdAt)}</span>
                      {canUpdateStatus ? (
                        <button
                          type="button"
                          disabled={updatingId === msg.id}
                          onClick={() => void handleCycleStatus(msg)}
                          title="Click to update status (Open -> In Review -> Resolved)"
                          className={cn(
                            "rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors",
                            msg.status === "Resolved"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : msg.status === "In Review"
                                ? "border-amber-300 bg-amber-50 text-amber-800"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-secondary",
                          )}
                        >
                          {msg.status}
                        </button>
                      ) : (
                        <span
                          className={cn(
                            "font-semibold",
                            msg.status === "Resolved"
                              ? "text-emerald-700"
                              : msg.status === "In Review"
                                ? "text-amber-700"
                                : "text-slate-600",
                          )}
                        >
                          {msg.status}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Send Message Form */}
          <form
            onSubmit={(e) => {
              void handleSend(e);
            }}
            className="space-y-1.5 border-t border-border bg-card p-2.5"
          >
            <Textarea
              rows={2}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                selectedType === "report_issue"
                  ? "Describe the issue clearly (page, lead phone, error)..."
                  : "Describe the new feature or improvement you want..."
              }
              className="min-h-[54px] resize-none text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">
                {selectedType === "report_issue"
                  ? "Option 1 · Report a Issue"
                  : "Option 2 · Request a Feature"}
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={isSending || !messageText.trim()}
                className="h-7 gap-1 px-3 text-xs font-semibold"
              >
                <Send className="h-3 w-3" aria-hidden="true" />
                {isSending ? "Sending..." : "Send"}
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Floating Chat Launcher Button under the Left Corner */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Close Chat With Team" : "Open Chat With Team"}
        data-testid="team-chat-launcher"
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-primary/20 bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-lg transition-all hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {isOpen ? (
          <X className="h-4 w-4" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
        )}
        <span>Chat</span>
      </button>
    </div>
  );
};
