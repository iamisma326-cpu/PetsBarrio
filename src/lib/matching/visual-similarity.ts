import type { ReportForMatching, VisualMatch } from "./visual-similarity-types";

type MobilenetModel = Awaited<ReturnType<typeof loadMobilenet>>;

async function loadMobilenet() {
  const { load } = await import("@tensorflow-models/mobilenet");
  return load({ version: 2, alpha: 0.5 });
}

let modelPromise: Promise<MobilenetModel> | null = null;
const embeddingCache = new Map<string, Promise<number[]>>();

function getModel() {
  modelPromise ??= loadMobilenet().catch((error: unknown) => {
    modelPromise = null;
    throw error;
  });
  return modelPromise;
}

async function getEmbedding(imageUrl: string): Promise<number[]> {
  let embeddingPromise = embeddingCache.get(imageUrl);
  if (!embeddingPromise) {
    embeddingPromise = (async () => {
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error("No se pudo descargar una de las fotos.");

      const objectUrl = URL.createObjectURL(await response.blob());
      const image = new Image();
      image.src = objectUrl;

      try {
        await image.decode();
        const model = await getModel();
        const tensor = model.infer(image, true);
        if (Array.isArray(tensor)) {
          tensor.forEach((item) => item.dispose());
          throw new Error("El modelo de similitud devolvió un resultado no compatible.");
        }

        try {
          return Array.from(await tensor.data());
        } finally {
          tensor.dispose();
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    })();

    embeddingCache.set(imageUrl, embeddingPromise);
    embeddingPromise.catch(() => embeddingCache.delete(imageUrl));
  }

  return embeddingPromise;
}

function cosineSimilarity(left: number[], right: number[]) {
  if (left.length !== right.length || left.length === 0) return 0;
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  for (let index = 0; index < left.length; index += 1) {
    const leftValue = left[index];
    const rightValue = right[index];
    dot += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) return 0;
  return Math.max(0, Math.min(1, dot / Math.sqrt(leftMagnitude * rightMagnitude)));
}

export async function findVisualMatches(
  report: ReportForMatching,
  candidates: ReportForMatching[],
  onProgress: (completed: number, total: number) => void,
): Promise<VisualMatch[]> {
  const reportEmbedding = await getEmbedding(report.photoUrl);
  const matches: VisualMatch[] = [];

  for (const [index, candidate] of candidates.slice(0, 12).entries()) {
    const candidateEmbedding = await getEmbedding(candidate.photoUrl);
    matches.push({
      report: candidate,
      similarity: Math.round(cosineSimilarity(reportEmbedding, candidateEmbedding) * 100),
    });
    onProgress(index + 1, Math.min(candidates.length, 12));
  }

  return matches.sort((left, right) => right.similarity - left.similarity);
}
