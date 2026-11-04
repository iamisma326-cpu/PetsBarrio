import { z } from "zod";

export const lostFoundReportSchema = z.object({
  reportType: z.enum(["lost", "found"]),
  speciesCode: z.enum(["dog", "cat", "other"]),
  petName: z.string().trim().max(80).optional(),
  description: z.string().trim().min(10).max(1000),
  region: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  lastSeenOn: z.string().date(),
});

export const lostFoundMessageSchema = z.object({
  body: z.string().trim().min(2).max(1000),
});

export const lostFoundFiltersSchema = z.object({
  reportType: z.enum(["lost", "found", "all"]).default("all"),
  speciesCode: z.enum(["dog", "cat", "other"]).optional(),
});
