import type { Metadata } from "next";
import { ClearAccountPages } from "@/components/offline-setup";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(60rem_30rem_at_50%_-10%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)] p-4">
      <ClearAccountPages />
      <LoginForm />
    </main>
  );
}
