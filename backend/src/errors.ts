import type { Context } from "hono";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const errorResponse = (error: unknown, context: Context) => {
  if (error instanceof ApiError) {
    return context.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.fields ? { fields: error.fields } : {}),
        },
      },
      error.status as 400,
    );
  }
  console.error(error);
  return context.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "サーバーで予期しないエラーが発生しました。",
      },
    },
    500,
  );
};

export const positiveId = (value: string, name: string) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1)
    throw new ApiError(400, "INVALID_ID", `${name}が正しくありません。`);
  return parsed;
};
