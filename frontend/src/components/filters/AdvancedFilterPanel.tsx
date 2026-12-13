import * as React from "react";
import { FilterPanel, type FilterPanelProps } from "@/components/common/FilterPanel";

export type AdvancedFilterPanelProps = FilterPanelProps;

export const AdvancedFilterPanel: React.FC<AdvancedFilterPanelProps> = (props) => {
  return <FilterPanel {...props} />;
};
