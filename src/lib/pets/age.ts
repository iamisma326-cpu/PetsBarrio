type PetBirthInfo = {
  birthDate?: string | null;
  birthYear?: number | null;
};

export function getPetAgeLabel(
  { birthDate, birthYear }: PetBirthInfo,
  today = new Date(),
): string | null {
  if (birthDate) {
    const [year, month, day] = birthDate.split("-").map(Number);
    let months = (today.getFullYear() - year) * 12 + today.getMonth() + 1 - month;
    if (today.getDate() < day) months -= 1;
    if (months < 0) return null;
    if (months < 1) return "Menos de 1 mes";
    if (months < 12) return `${months} ${months === 1 ? "mes" : "meses"}`;
    const years = Math.floor(months / 12);
    return `${years} ${years === 1 ? "año" : "años"}`;
  }

  if (birthYear) {
    const years = today.getFullYear() - birthYear;
    return years < 1 ? "Menos de 1 año (aprox.)" : `≈ ${years} ${years === 1 ? "año" : "años"}`;
  }

  return null;
}
