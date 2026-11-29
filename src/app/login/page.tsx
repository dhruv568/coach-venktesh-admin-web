import { Suspense } from "react";
import { LoginClient } from "@/components/features/auth/login-client";
import { Skeleton } from "@/components/ui/state-views";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-8">
          <Skeleton className="h-[460px] w-full max-w-md rounded-2xl" />
        </div>
      }
    >
      <LoginClient />
    </Suspense>
  );
}
