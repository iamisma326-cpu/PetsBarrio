import Image from "next/image";

type AnimalPhotoFeatureProps = {
  animal: "cat" | "dog";
  alt: string;
  eyebrow: string;
  caption: string;
};

const photos = {
  cat: {
    src: "/images/cat-portrait.jpg",
    width: 1200,
    height: 1680,
  },
  dog: {
    src: "/images/dog-portrait.jpg",
    width: 1400,
    height: 2245,
  },
};

export function AnimalPhotoFeature({
  animal,
  alt,
  eyebrow,
  caption,
}: AnimalPhotoFeatureProps) {
  const photo = photos[animal];

  return (
    <figure className="animal-photo-feature">
      <Image
        src={photo.src}
        alt={alt}
        width={photo.width}
        height={photo.height}
        sizes="(max-width: 700px) 100vw, 50vw"
      />
      <figcaption>
        <span>{eyebrow}</span>
        <strong>{caption}</strong>
      </figcaption>
    </figure>
  );
}

export function AnimalPhotoPair() {
  return (
    <figure className="animal-photo-pair">
      <div className="animal-photo-pair-dog">
        <Image
          src={photos.dog.src}
          alt="Perro acompañado durante sus cuidados"
          width={photos.dog.width}
          height={photos.dog.height}
          sizes="(max-width: 700px) 55vw, 32vw"
        />
      </div>
      <div className="animal-photo-pair-cat">
        <Image
          src={photos.cat.src}
          alt="Gato atento y curioso"
          width={photos.cat.width}
          height={photos.cat.height}
          sizes="(max-width: 700px) 42vw, 25vw"
        />
      </div>
      <figcaption>Un cuidado que acompaña a cada mascota.</figcaption>
    </figure>
  );
}
