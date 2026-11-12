import type { Metadata } from "next";

import { LandingFooter, LandingHeader } from "@/components/landing-chrome";
import { LostFoundBoard } from "@/components/lost-found-board";

export const metadata: Metadata = {
  title: "Mascotas perdidas y encontradas",
  description:
    "Publica o busca avisos de mascotas perdidas y encontradas. Compara fotos para revisar posibles coincidencias en VetBarrio.",
};

export default function LostFoundPage() {
  return (
    <main className="ph-root">
      <LandingHeader />
      <LostFoundBoard />
      <div className="ph-page-end" aria-hidden="true" />
      <LandingFooter />
    </main>
  );
}
