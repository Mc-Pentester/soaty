export class InvalidJsonBodyError extends Error {
  constructor() {
    super("INVALID_JSON");
    this.name = "InvalidJsonBodyError";
  }
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) throw new InvalidJsonBodyError();
    throw error;
  }
}
