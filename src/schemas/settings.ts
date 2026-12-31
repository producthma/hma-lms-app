import { z } from "zod";

export const testEmailSchema = z.object({
  to: z.string().trim().email("Enter a valid email address"),
});

export type TestEmailInput = z.infer<typeof testEmailSchema>;
