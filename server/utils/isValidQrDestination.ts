const INTERNAL_ORIGIN = "https://internal.invalid";

export function isValidQrDestination(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    !value.startsWith("/") ||
    value.startsWith("//")
  ) {
    return false;
  }

  let destination: URL;

  try {
    destination = new URL(value, INTERNAL_ORIGIN);
  } catch {
    return false;
  }

  if (destination.origin !== INTERNAL_ORIGIN) {
    return false;
  }

  let pathname: string;

  try {
    pathname = decodeURIComponent(destination.pathname);
  } catch {
    return false;
  }

  return pathname.replace(/\/+$/, "") !== "/qr";
}
