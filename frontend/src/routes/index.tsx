import * as React from "react"
import { Navigate, Route, Routes } from "react-router-dom"
import { MainLayout } from "@/layouts"
import { HomePage, NotFoundPage } from "@/pages"

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Route>
    </Routes>
  )
}
