import type { ComponentType, ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface FormShellProps {
  /** Inside a dialog or sheet: no card and no heading (the dialog has its own title). */
  embedded?: boolean;
  title: string;
  icon: ComponentType<{ className?: string }>;
  /** Rendered after the form, outside the card body (the money-guard dialogs). */
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * The create forms keep their fields, validation and submit handler exactly as
 * they were. This only decides what sits around them: the card they have always
 * had, or nothing when a dialog already frames them.
 */
export function FormShell({ embedded = false, title, icon: Icon, footer, children }: FormShellProps) {
  if (embedded) {
    return (
      <>
        {children}
        {footer}
      </>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="h-5 w-5" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
      {footer}
    </Card>
  );
}
