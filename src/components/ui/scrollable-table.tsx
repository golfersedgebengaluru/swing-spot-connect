import * as React from "react";
import { TableScrollArea } from "@/components/ui/table-scroll-area";

interface ScrollableTableProps extends React.HTMLAttributes<HTMLDivElement> {
  minWidth?: string;
  /** Kept for compatibility; the scrollbar replaces the swipe hint. */
  hideHint?: boolean;
}

export const ScrollableTable = React.forwardRef<HTMLDivElement, ScrollableTableProps>(
  ({ children, minWidth = "650px", hideHint: _hideHint, ...props }, ref) => (
    <TableScrollArea ref={ref} {...props}>
      <div style={{ minWidth }}>{children}</div>
    </TableScrollArea>
  ),
);
ScrollableTable.displayName = "ScrollableTable";
