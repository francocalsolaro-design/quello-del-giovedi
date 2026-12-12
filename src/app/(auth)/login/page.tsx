import { LoginForm } from "@/components/auth-forms";

export const metadata = { title: "Accedi" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  return (
    <>
      <h1 className="h-display mb-6 text-2xl">Accedi</h1>
      <LoginForm next={next} />
    </>
  );
}
