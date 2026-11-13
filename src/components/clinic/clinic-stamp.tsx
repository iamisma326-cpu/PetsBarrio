/**
 * Sello de la clínica para la receta impresa.
 *
 * Se dibuja como SVG en vez de una imagen fija por dos razones: se adapta al
 * nombre real de cada clínica y se imprime nítido a cualquier tamaño, sin
 * depender de un archivo subido.
 *
 * Es decorativo: el `<title>` lo describe para lectores de pantalla, pero no
 * reemplaza la firma manuscrita del veterinario.
 */
export function ClinicStamp({
  clinicName,
  city,
  licenseNumber,
  createdAt,
}: {
  clinicName: string;
  city: string;
  licenseNumber: string | null;
  createdAt: Date;
}) {
  // Las siglas del nombre dan el centro del sello: "Veterinaria Huellitas" → "VH".
  const initials = clinicName
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word))
    .filter((word) => !/^(de|del|la|el|los|las|y)$/i.test(word))
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  const issued = createdAt.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  // El texto del arco superior se reparte sobre un círculo.
  const arcText = clinicName.toUpperCase().slice(0, 34);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const arcLength = Math.min(circumference * 0.62, arcText.length * 9.4);

  return (
    <svg
      viewBox="0 0 140 140"
      className="prescription-stamp"
      role="img"
      aria-label={`Sello de ${clinicName}`}
    >
      <title>Sello de {clinicName}</title>
      {/* Doble círculo, como los sellos notariales */}
      <circle cx="70" cy="70" r="64" fill="none" stroke="#1e8449" strokeWidth="2.5" />
      <circle cx="70" cy="70" r="56" fill="none" stroke="#1e8449" strokeWidth="0.9" />

      <defs>
        {/* Arco para el nombre de la clínica */}
        <path id="stamp-arc" d="M 70,70 m -52,0 a 52,52 0 1,1 104,0" fill="none" />
      </defs>

      <text
        fill="#1e8449"
        fontSize="9.2"
        fontWeight="700"
        letterSpacing="1.1"
        textAnchor="middle"
      >
        <textPath
          href="#stamp-arc"
          startOffset="50%"
          textLength={arcLength}
          lengthAdjust="spacing"
        >
          {arcText}
        </textPath>
      </text>

      {/* Centro: siglas */}
      <text
        x="70"
        y="76"
        fill="#1e8449"
        fontSize="30"
        fontWeight="800"
        letterSpacing="1"
        textAnchor="middle"
      >
        {initials || "V"}
      </text>

      {/* Ciudad y fecha */}
      <text x="70" y="96" fill="#1e8449" fontSize="7.4" textAnchor="middle" letterSpacing="0.6">
        {city.toUpperCase()}
      </text>
      <text x="70" y="105" fill="#6c7a89" fontSize="6.6" textAnchor="middle">
        {issued}
      </text>

      {licenseNumber ? (
        <text x="70" y="118" fill="#6c7a89" fontSize="6.2" textAnchor="middle">
          {licenseNumber}
        </text>
      ) : null}
    </svg>
  );
}

/**
 * Firma manuscrita simulada.
 *
 * No es una firma digital ni tiene validez legal: es una guía visual sobre la
 * línea para que el veterinario firme encima con lapicero. El texto legal
 * sigue siendo el número de colegiatura impreso debajo.
 */
export function SignatureScribble({ name }: { name: string }) {
  // La rúbrica se deriva del nombre para que no sea idéntica en todas las
  // recetas, pero siempre igual para el mismo veterinario.
  const seed = Array.from(name).reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const wave = (offset: number) => 6 + ((seed + offset) % 10);

  const path = [
    `M 8 ${38 + wave(1)}`,
    `C ${20} ${18 + wave(2)}, ${34} ${52 - wave(3)}, ${46} ${30 + wave(4)}`,
    `C ${58} ${12 + wave(5)}, ${62} ${48 - wave(6)}, ${74} ${32 + wave(7)}`,
    `C ${86} ${18 + wave(8)}, ${96} ${44 - wave(9)}, ${112} ${26 + wave(10)}`,
    `C ${130} ${10 + wave(11)}, ${146} ${40}, ${162} ${24 + wave(12)}`,
  ].join(" ");

  return (
    <svg viewBox="0 0 170 60" className="prescription-scribble" aria-hidden="true" focusable="false">
      <path
        d={path}
        fill="none"
        stroke="#1d3d6b"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.75"
      />
      {/* Trazo de salida, como el final de una rúbrica */}
      <path
        d={`M 14 ${52} C 46 ${56 + (seed % 4)}, 104 ${44}, 168 ${50 + (seed % 5)}`}
        fill="none"
        stroke="#1d3d6b"
        strokeWidth="1"
        strokeLinecap="round"
        opacity="0.45"
      />
    </svg>
  );
}
