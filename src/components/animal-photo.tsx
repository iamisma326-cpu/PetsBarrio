import Image from "next/image";

type AnimalPhotoFeatureProps = {
  animal: "beach" | "cat" | "together";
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
  community: {
    src: "/images/cat-community.jpg",
    width: 1000,
    height: 688,
  },
  together: {
    src: "/images/dogs-together.jpg",
    width: 1400,
    height: 935,
  },
  beach: {
    src: "/images/dog-beach.jpg",
    width: 1400,
    height: 2097,
  },
  pug: {
    src: "/images/dog-pug-hoodie.jpg",
    width: 1000,
    height: 1333,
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
          src={photos.pug.src}
          alt="Perro pug con sudadera amarilla sobre fondo azul"
          width={photos.pug.width}
          height={photos.pug.height}
          sizes="(max-width: 700px) 55vw, 32vw"
        />
      </div>
      <div className="animal-photo-pair-cat">
        <Image
          src={photos.community.src}
          alt="Gato blanco y negro descansando en un lugar tranquilo"
          width={photos.community.width}
          height={photos.community.height}
          sizes="(max-width: 700px) 42vw, 25vw"
        />
      </div>
      <figcaption>Un cuidado que acompaña a cada mascota.</figcaption>
    </figure>
  );
}
