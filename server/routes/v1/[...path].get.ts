import { ContentError, readContent } from "../../../shared/content/api";

export default defineEventHandler(event => {
  const { pathname, searchParams } = getRequestURL(event);
  setResponseHeader(event, "Content-Type", "application/json; charset=utf-8");
  try {
    return readContent(pathname, searchParams);
  } catch (error) {
    if (!(error instanceof ContentError)) throw error;
    setResponseStatus(event, error.status);
    return { error: error.message };
  }
});
