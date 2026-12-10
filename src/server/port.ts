/** Default HTTP port. Picked to stay clear of 8080, which many other services use. */
export const DEFAULT_PORT = 9889;

/** Port the API listens on: `PORT` from the environment, or {@link DEFAULT_PORT} when unset or blank. */
export function resolvePort(env: { PORT?: string | undefined }): number {
  const raw = env.PORT?.trim();
  if (!raw) return DEFAULT_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT "${env.PORT}": expected an integer between 0 and 65535`);
  }
  return port;
}
