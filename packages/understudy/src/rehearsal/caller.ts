import { runInThisContext } from "node:vm";

type Move = <Method extends (...given: never[]) => unknown>(method: Method) => Method;

const MOVED = "(method) => (...given) => method(...given)";

/**
 * Playwright files a test under the line that calls `test`. For ours that would be a line in this
 * package, so running only the developer's own file would find nothing. This moves a call to the
 * line where `ours` was called.
 */
export function toCallerOf(ours: Function): Move {
  const { prepareStackTrace } = Error;
  const here: { stack?: NodeJS.CallSite[] } = {};
  try {
    Error.prepareStackTrace = (_, sites) => sites;
    Error.captureStackTrace(here, ours);
    const caller = here.stack?.[0];
    const filename = caller?.getFileName();
    if (!filename) return (method) => method;
    const lineOffset = caller!.getLineNumber()! - 1;
    const columnOffset = caller!.getColumnNumber()! - 1 - MOVED.lastIndexOf("method(");
    return runInThisContext(MOVED, { filename, lineOffset, columnOffset });
  } finally {
    Error.prepareStackTrace = prepareStackTrace;
  }
}
