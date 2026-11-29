import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getVerifiedSuperAdmin } from "@/lib/server/backend-client";
import { AdminShell } from "@/components/layout/admin-shell";
import { PageSkeleton } from "@/components/ui/state-views";

async function AuthenticatedAdminGate({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await getVerifiedSuperAdmin();
  if (!session) {
    redirect("/login");
  }
  return <AdminShell session={session}>{children}</AdminShell>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-6 sm:p-10">
          <PageSkeleton />
        </div>
      }
    >
      <AuthenticatedAdminGate>{children}</AuthenticatedAdminGate>
    </Suspense>
  );
}
