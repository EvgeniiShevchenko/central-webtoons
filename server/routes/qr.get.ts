import qrConfig from "~/data/config/qr.json";
import { isValidQrDestination } from "../utils/isValidQrDestination";

export default defineEventHandler((event) => {
  setResponseHeader(event, "Cache-Control", "no-store, max-age=0");

  const destination: unknown = qrConfig.destination;

  if (!isValidQrDestination(destination)) {
    throw createError({
      statusCode: 500,
      statusMessage: "Invalid QR redirect destination",
    });
  }

  return sendRedirect(event, destination, 307);
});
