import { ResetForm } from "@/components/auth-forms";

export const metadata = { title: "Password dimenticata" };

export default function ResetPage() {
  return (
    <>
      <h1 className="h-display mb-2 text-2xl">Password dimenticata</h1>
      <p className="mb-6 text-sm text-muted">Ti mandiamo un link via email per sceglierne una nuova.</p>
      <ResetForm />
    </>
  );
}
