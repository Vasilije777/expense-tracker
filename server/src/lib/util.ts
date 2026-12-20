export const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const currentMonth = () => new Date().toISOString().slice(0, 7);
