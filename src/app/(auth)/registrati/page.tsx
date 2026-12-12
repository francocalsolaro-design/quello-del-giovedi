import { SignUpForm } from "@/components/auth-forms";

export const metadata = { title: "Crea account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="h-display mb-2 text-2xl">Crea account</h1>
      <p className="mb-6 text-sm text-muted">L&apos;app è riservata al gruppo: dopo la registrazione un amministratore approverà il tuo account.</p>
      <SignUpForm />
    </>
  );
}
