import Link from "next/link";
import { BottomNav } from "@/components/bottom-nav";
import { IconSettings } from "@/components/icons";
import { Logo } from "@/components/logo";
import { requireMember } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await requireMember();
  const name = viewer.profile?.display_name || viewer.email || "Account";
  return (
    <div className="min-h-dvh">
      <header className="pt-safe sticky top-0 z-30 border-b border-line/60 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link href="/" aria-label="Home">
            <Logo size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            {viewer.isAdmin && (
              <Link href="/gestione" className="rounded-full p-2.5 text-muted hover:text-fg" aria-label="Gestione">
                <IconSettings />
              </Link>
            )}
            <Link
              href="/account"
              className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-panel-2 font-display text-sm font-bold text-lime ring-1 ring-line"
              aria-label="Il mio account"
            >
              {name.slice(0, 1).toUpperCase()}
            </Link>
          </div>
        </div>
      </header>
      <main className="pb-safe mx-auto max-w-2xl px-4 pt-5">{children}</main>
      <BottomNav />
    </div>
  );
}
