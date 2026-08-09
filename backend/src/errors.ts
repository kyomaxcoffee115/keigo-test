export class ApiError extends Error {
  constructor(
    public readonly status: 400 | 404 | 500,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const parsePositiveId = (value: string, label: string): number => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new ApiError(400, `${label}が正しくありません。`);
  return id;
};
