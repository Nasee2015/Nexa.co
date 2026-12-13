import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MainLayout } from "@/layouts";
import {
  DesignSystemPage,
  HomePage,
  ModulePlaceholderPage,
  NotFoundPage,
} from "@/pages";
import { DESIGN_SYSTEM_NAV_META, WAYTONE_NAV_ITEMS } from "./navigation";

const PLACEHOLDER_NAV_ITEMS = WAYTONE_NAV_ITEMS.filter((item) => item.path !== "/");

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path={DESIGN_SYSTEM_NAV_META.path} element={<DesignSystemPage />} />
        {PLACEHOLDER_NAV_ITEMS.map((item) => (
          <Route
            key={item.key}
            path={item.path}
            element={<ModulePlaceholderPage moduleConfig={item} />}
          />
        ))}
        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Route>
    </Routes>
  );
};
