import { z } from "zod";

export const createPetSchema = z.object({
  name: z.string().trim().min(1).max(80),
  speciesCode: z.enum(["dog", "cat", "other"]),
  birthDate: z
    .string()
    .date()
    .optional()
    .or(z.literal("")),
});

export const createVaccinationSchema = z.object({
  vaccineCode: z.string().trim().min(1).max(48),
  administeredOn: z.string().date(),
  nextDueOn: z.string().date().optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional(),
});
