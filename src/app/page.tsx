import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getVerifiedSuperAdmin } from "@/lib/server/backend-client";
import { PageSkeleton } from "@/components/ui/state-views";

async function RootRedirect(): Promise<React.ReactNode> {
  await connection();
  const admin = await getVerifiedSuperAdmin();
  if (admin) {
    redirect("/dashboard");
  }
  redirect("/login");
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl p-10">
          <PageSkeleton />
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
