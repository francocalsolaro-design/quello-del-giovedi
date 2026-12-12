import { NameForm, PasswordForm } from "@/components/admin-forms";
import { IconLogout } from "@/components/icons";
import { Badge, Notice, PageHeader, Section } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";

export const metadata = { title: "Il mio account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const viewer = await requireMember();
  const sp = await searchParams;
  const resetting = sp["nuova-password"] === "1";
  return (
    <div>
      <PageHeader title="Il mio account" subtitle={viewer.email} />
      <div className="flex flex-wrap gap-2">
        {viewer.isAdmin && <Badge tone="lime">Amministratore</Badge>}
        {viewer.canRate && !viewer.isAdmin && <Badge>Pagellista</Badge>}
        {viewer.profile?.can_vote && <Badge>Votante</Badge>}
      </div>
      {resetting && (
        <div className="mt-4">
          <Notice tone="warn">Scegli ora la tua nuova password.</Notice>
        </div>
      )}
      <Section title="Nuova password">
        <PasswordForm />
      </Section>
      <Section title="Nome visualizzato">
        <NameForm name={viewer.profile?.display_name ?? ""} />
      </Section>
      <Section title="Installa l'app">
        <div className="card space-y-2 p-4 text-sm text-muted">
          <p><span className="font-semibold text-fg">iPhone (Safari):</span> tocca Condividi <span aria-hidden>⎋</span> → &quot;Aggiungi alla schermata Home&quot;.</p>
          <p><span className="font-semibold text-fg">Android (Chrome):</span> menu ⋮ → &quot;Installa app&quot; o &quot;Aggiungi a schermata Home&quot;.</p>
          <p><span className="font-semibold text-fg">Computer (Chrome/Edge):</span> icona di installazione nella barra dell&apos;indirizzo.</p>
        </div>
      </Section>
      <form action={signOut} className="mt-8">
        <button className="btn-secondary w-full">
          <IconLogout /> Esci
        </button>
      </form>
    </div>
  );
}
