/**
 * The engine compiles without the DOM lib or Node types (tsconfig.engine.json), so the one platform API it uses,
 * the WHATWG `TextDecoder` (present in every supported browser and in Node), is declared here.
 */
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean; ignoreBOM?: boolean });
  readonly encoding: string;
  decode(input?: Uint8Array): string;
}
