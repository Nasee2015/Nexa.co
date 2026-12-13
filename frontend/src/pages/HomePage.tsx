import * as React from "react";
import { ErrorState, LoadingState } from "@/components";
import { useDashboard } from "@/hooks";
import {
  DashboardSectionsGrid,
  OverviewKpiGrid,
  QuickActionsBar,
  RecentActivitiesCard,
  WelcomeBanner,
} from "@/modules/dashboard";

export const HomePage: React.FC = () => {
  const { data, isLoading, error, refresh } = useDashboard();

  return (
    <div className="space-y-6">
      <WelcomeBanner
        hasDatabaseTables={data.hasDatabaseTables}
        statusMessage={data.statusMessage}
        isLoading={isLoading}
        onRefresh={refresh}
      />

      {error ? (
        <ErrorState
          title="Unable to load dashboard data"
          description={error}
          onRetry={refresh}
        />
      ) : null}

      {isLoading && !error ? (
        <LoadingState label="Loading Waytone executive overview..." rows={5} />
      ) : null}

      {!isLoading && !error ? (
        <>
          <OverviewKpiGrid
            metrics={data.overview}
            hasDatabaseTables={data.hasDatabaseTables}
          />
          <QuickActionsBar />
          <DashboardSectionsGrid snapshot={data} />
          <RecentActivitiesCard activities={data.recentActivities} />
        </>
      ) : null}
    </div>
  );
};
