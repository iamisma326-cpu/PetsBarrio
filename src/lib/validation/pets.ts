import { z } from "zod";

export const PET_SPECIES_CODES = [
  "dog",
  "cat",
  "rabbit",
  "hamster",
  "guinea-pig",
  "bird",
  "turtle",
  "reptile",
  "fish",
  "other",
] as const;

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

export const createPetSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    speciesCode: z.enum(PET_SPECIES_CODES),
    breedCode: z.string().trim().min(1).max(48),
    birthDate: z
      .string()
      .date()
      .optional()
      .or(z.literal("")),
    birthYear: z.number().int().min(1900).max(2100).nullable().optional(),
    weightKg: z.number().positive().max(200).nullable().optional(),
    allergies: optionalText(500),
    medicalConditions: optionalText(500),
    notes: optionalText(500),
  })
  .superRefine((pet, context) => {
    if (pet.birthDate && pet.birthYear) {
      context.addIssue({
        code: "custom",
        path: ["birthYear"],
        message: "Indica la fecha exacta o el año aproximado, no ambos.",
      });
    }
  });

export const updatePetSchema = createPetSchema;

export const createVaccinationSchema = z.object({
  vaccineCode: z.string().trim().min(1).max(48),
  administeredOn: z.string().date(),
  nextDueOn: z.string().date().optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional(),
});
