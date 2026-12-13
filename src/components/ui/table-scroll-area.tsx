import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";
import { cn } from "@/lib/utils";

export const TableScrollContext = React.createContext(false);

/** One touch/keyboard scroll surface with an OS-independent, visible top scrollbar. */
export const TableScrollArea = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <ScrollAreaPrimitive.Root type="always" className={cn("relative min-w-0 w-full max-w-full overflow-hidden", className)}>
      <ScrollAreaPrimitive.Viewport
        ref={ref}
        tabIndex={0}
        aria-label="Scrollable table"
        className="w-full max-w-full pt-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&>div]:!block"
        {...props}
      >
        <TableScrollContext.Provider value={true}>{children}</TableScrollContext.Provider>
      </ScrollAreaPrimitive.Viewport>
      <ScrollAreaPrimitive.ScrollAreaScrollbar orientation="horizontal" className="!top-0 !bottom-auto z-30 flex h-3 touch-none select-none flex-col bg-muted p-0.5">
        <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 rounded-full bg-muted-foreground/60" />
      </ScrollAreaPrimitive.ScrollAreaScrollbar>
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  ),
);
TableScrollArea.displayName = "TableScrollArea";
