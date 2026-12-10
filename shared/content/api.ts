import { resources } from "./catalog.ts";
import { readResource } from "./resources.ts";

export { resources };
export { ContentError } from "./resources.ts";

type Result = ReturnType<typeof readResource>;
export function readContent(path: string, query?: URLSearchParams): Result;
export function readContent(source: typeof resources, path: string, query?: URLSearchParams): Result;
export function readContent(...args: [string, URLSearchParams?] | Parameters<typeof readResource>): Result {
  if (typeof args[0] === "string") {
    const [path, query] = args as [string, URLSearchParams?];
    return readResource(resources, path, query);
  }
  return readResource(...args as Parameters<typeof readResource>);
}
