import * as React from "react";
import { SearchInput, type SearchInputProps } from "@/components/common/SearchInput";

export type TableSearchProps = SearchInputProps;

export const TableSearch: React.FC<TableSearchProps> = ({
  placeholder = "Search table records...",
  ...props
}) => {
  return <SearchInput placeholder={placeholder} {...props} />;
};
