import { z } from "zod";

const answerSchema = z
  .object({
    questionId: z.string().trim().min(1).max(64),
    selectedOption: z.number().int().min(0).max(3),
  })
  .strict();

export function createAttemptSchema(maxQuestions: number) {
  return z
    .object({
      attemptId: z.string().uuid(),
      questionSetId: z.string().trim().min(1).max(64),
      answers: z.array(answerSchema).min(1).max(maxQuestions),
    })
    .strict()
    .superRefine((value, context) => {
      const questionIds = new Set<string>();
      value.answers.forEach((answer, index) => {
        if (questionIds.has(answer.questionId)) {
          context.addIssue({
            code: "custom",
            path: ["answers", index, "questionId"],
            message: "Duplicate question identifier",
          });
        }
        questionIds.add(answer.questionId);
      });
    });
}

export type AttemptRequest = z.infer<ReturnType<typeof createAttemptSchema>>;
