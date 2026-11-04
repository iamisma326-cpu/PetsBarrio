import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function SiteHeader({ backHref = "/" }: { backHref?: string }) {
  return (
    <header className="page-shell flex items-center justify-between py-5">
      <Link href="/" className="brand-lockup" aria-label="VetBarrio, inicio">
        <span className="brand-mark">V</span>
        <span>VetBarrio</span>
      </Link>
      <Link href={backHref} className="button button-quiet px-3 sm:px-4">
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Volver</span>
      </Link>
    </header>
  );
}
