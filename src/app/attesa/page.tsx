import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getViewer } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";

export const metadata = { title: "In attesa di approvazione" };

export default async function PendingPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.isMember) redirect("/");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo size="lg" />
      <div>
        <h1 className="h-display text-2xl">Quasi fatto!</h1>
        <p className="mt-2 text-muted">
          Il tuo account ({viewer.email}) è stato creato ed è in attesa di approvazione da parte di un amministratore.
          Avvisalo nel gruppo WhatsApp, poi ricarica questa pagina.
        </p>
      </div>
      <div className="flex w-full flex-col gap-3">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- ricarica completa voluta */}
        <a href="/" className="btn-primary">Ricarica</a>
        <form action={signOut}>
          <button className="btn-ghost w-full">Esci</button>
        </form>
      </div>
    </main>
  );
}
