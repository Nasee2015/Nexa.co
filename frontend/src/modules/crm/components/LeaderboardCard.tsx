import * as React from "react";
import { Trophy } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import type { CrmLeaderboardEntry } from "@/types";
import { cn } from "@/utils";

export interface LeaderboardCardProps {
  entries: readonly CrmLeaderboardEntry[];
  currentUserId: string | null;
  title?: string;
  description?: string;
}

export const LeaderboardCard: React.FC<LeaderboardCardProps> = ({
  entries,
  currentUserId,
  title = "Staff Points Leaderboard",
  description = "Counsellor points and Demo Mentor points remain separated and system-audited.",
}) => {
  const myIndex = currentUserId
    ? entries.findIndex((item) => item.userId === currentUserId)
    : -1;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
              <Trophy className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="text-base">{title}</CardTitle>
              <CardDescription className="text-xs">{description}</CardDescription>
            </div>
          </div>
          {myIndex >= 0 ? (
            <Badge variant="info">My Rank: #{myIndex + 1}</Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent>
        {entries.length === 0 ? (
          <EmptyState
            title="No Leaderboard Points Recorded"
            description="Points automatically credit from verified calls, completed follow-ups, and confirmed admissions."
          />
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
            {entries.map((entry, index) => {
              const isSelf = currentUserId === entry.userId;
              return (
                <div
                  key={entry.membershipId}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm",
                    isSelf && "bg-primary/10",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {entry.fullName} {isSelf ? "(You)" : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">{entry.roleName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Badge variant="outline">Counsellor: {entry.counsellorPoints}</Badge>
                    <Badge variant="outline">Mentor: {entry.demoMentorPoints}</Badge>
                    <Badge variant="info">{entry.totalPoints} pts</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
