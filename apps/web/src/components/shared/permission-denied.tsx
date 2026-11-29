import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function PermissionDenied({
  href = "/dashboard",
  label = "Back to dashboard",
  description = "Your role does not have access to this area. Contact an organization Owner if you need access.",
}: {
  href?: string;
  label?: string;
  description?: string;
}) {
  return (
    <Card className="max-w-xl gap-5 border p-6 shadow-none ring-0 sm:p-8">
      <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
        <ShieldAlert aria-hidden="true" size={24} />
      </span>
      <div className="space-y-2">
        <h1 className="text-2xl font-medium tracking-tight">
          Permission denied
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <Button
        nativeButton={false}
        render={<Link href={href} />}
        variant="outline"
        className="min-h-11 w-fit rounded-full px-5 no-underline"
        role="link"
      >
        {label}
      </Button>
    </Card>
  );
}
