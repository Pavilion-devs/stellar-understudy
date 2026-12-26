// The pretend wallet normally runs in Node, where Buffer is always there.
import { Buffer } from "buffer/";

globalThis.Buffer ??= Buffer as unknown as typeof globalThis.Buffer;
