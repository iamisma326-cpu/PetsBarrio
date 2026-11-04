export type ReportForMatching = {
  id: string;
  reportType: "lost" | "found";
  speciesCode: string;
  speciesName: string;
  petName: string | null;
  description: string;
  region: string;
  district: string;
  lastSeenOn: string;
  photoUrl: string;
};

export type VisualMatch = {
  report: ReportForMatching;
  similarity: number;
};
