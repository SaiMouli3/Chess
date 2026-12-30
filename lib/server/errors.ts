export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) { super(message); }
}
export const notFound = (what = "That page") => new AppError(404, "not_found", `${what} could not be found.`);
export const forbidden = () => new AppError(403, "forbidden", "You do not have access to this.");
