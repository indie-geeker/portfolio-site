export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues?: unknown,
  ) {
    super(message);
  }
}
export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
export function failure(error: unknown) {
  if (error instanceof AppError)
    return json(
      {
        error: {
          code: error.code,
          message: error.message,
          issues: error.issues,
        },
      },
      error.status,
    );
  if (error && typeof error === "object" && "issues" in error)
    return json(
      {
        error: {
          code: "INVALID_CONTENT",
          message: "请检查填写的内容",
          issues: error.issues,
        },
      },
      422,
    );
  console.error(
    "[content]",
    error instanceof Error ? error.message : "unknown error",
  );
  return json(
    { error: { code: "UNAVAILABLE", message: "服务暂不可用，请稍后重试" } },
    503,
  );
}
export async function readJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError(415, "TYPE", "需要 JSON 请求");
  const reader = request.body?.getReader();
  if (!reader) throw new AppError(422, "BODY", "请求为空");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 3 * 1024 * 1024) {
        await reader.cancel();
        throw new AppError(413, "LIMIT", "正文过大");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(422, "JSON", "请求格式错误");
  }
}
