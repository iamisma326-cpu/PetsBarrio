import { z } from "zod";

export const saveProfileSchema = z.object({
  givenNames: z.string().trim().min(1).max(120),
  surnames: z.string().trim().min(1).max(120),
});
