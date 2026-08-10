interface ApiErrorBody {
  error?: { message?: string };
}

export const apiRequest = async <T>(
  path: string,
  init?: RequestInit,
): Promise<T> => {
  const response = await fetch(path, { ...init, credentials: "include" });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new Error(body.error?.message ?? "操作を完了できませんでした。");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
};

export const apiPost = <T>(
  path: string,
  body: unknown,
  idempotencyKey?: string,
) =>
  apiRequest<T>(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify(body),
  });

export const newIdempotencyKey = () => crypto.randomUUID();
