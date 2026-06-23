import type { Metadata } from "next";
import LoginForm from "@/components/shared/LoginForm";

export const metadata: Metadata = { title: "Sign In" };

export default function LoginPage() {
  return (
    <div className="rounded-xl border border-border bg-card p-8 shadow-sm">
      <h1 className="text-2xl font-bold tracking-tight mb-1">Welcome back</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Sign in to your account to continue.
      </p>
      <LoginForm />
    </div>
  );
}
