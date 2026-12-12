"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconHome, IconMatches, IconPlayers, IconTable, IconTrophy } from "./icons";

const ITEMS = [
  { href: "/", label: "Home", Icon: IconHome },
  { href: "/partite", label: "Partite", Icon: IconMatches },
  { href: "/giocatori", label: "Giocatori", Icon: IconPlayers },
  { href: "/classifiche", label: "Classifiche", Icon: IconTable },
  { href: "/premi", label: "Premi", Icon: IconTrophy },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="bottom-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink/95 backdrop-blur" aria-label="Sezioni">
      <ul className="mx-auto grid max-w-2xl grid-cols-5">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  active ? "text-lime" : "text-muted hover:text-fg"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon width={24} height={24} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
