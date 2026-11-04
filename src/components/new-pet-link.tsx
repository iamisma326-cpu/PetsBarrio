import Link from "next/link";
import { Plus } from "lucide-react";

export function NewPetLink() {
  return (
    <Link href="/dashboard/pets/new" className="button button-primary min-h-11 justify-center px-4">
      <Plus size={17} aria-hidden="true" /> Agregar mascota
    </Link>
  );
}
