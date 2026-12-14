import { z } from "zod";

// Zod validation schemas for API requests and User Entities
export const historySchema = z.object({
  id: z.string().min(1, "L'ID de l'historique est obligatoire."),
  sport: z.enum(["football", "hockey", "basketball", "handball", "rugby", "tennis"]),
  homeTeam: z.string().min(1, "L'équipe à domicile est obligatoire."),
  awayTeam: z.string().min(1, "L'équipe à l'extérieur est obligatoire."),
  predictionData: z.record(z.string(), z.any())
});

export const betSchema = z.object({
  id: z.string().min(1, "L'ID du pari est obligatoire."),
  matchName: z.string().min(1, "Le nom du match est obligatoire."),
  sport: z.enum(["football", "hockey", "basketball", "handball", "rugby", "tennis"]),
  odds: z.number().positive("La cote doit être supérieure à 0."),
  stake: z.number().positive("La mise doit être supérieure à 0."),
  betType: z.string().min(1, "Le type de pari est obligatoire."),
  prediction: z.string().min(1, "La prédiction est obligatoire."),
  status: z.enum(["pending", "won", "lost"]).default("pending")
});

export const bankrollSchema = z.object({
  initialBalance: z.number().nonnegative("Le solde initial doit être supérieur ou égal à 0."),
  currentBalance: z.number().nonnegative("Le solde actuel doit être supérieur ou égal à 0."),
  currency: z.string().max(10, "La devise doit faire 10 caractères maximum.").default("CFA")
});
