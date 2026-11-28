import {
  collectMacroDefinitions as collectDefinitions,
  parseBlocks,
  expandInlineStatements,
  parseFile,
  symbolKey,
} from "m68k-parser";
import type { BlockStructure, MacroDefinition, ParsedFile } from "m68k-parser";
import { type TextDocument } from "vscode-languageserver-textdocument";

import { readDocumentFromUri, resolveIncludeLines } from "./files";
import { processSymbols, type Symbols } from "./symbols";
import { type Context } from "./context";
import { symbolsCaseSensitive } from "./config";
import { platformEvidence, type Platform } from "./platform";
import { configFor } from "./documentConfigs";
import {
  analyzeConditionals,
  type AssemblyConstants,
} from "./inactiveConditionals";

/**
 * What every file in the workspace contributes to resolution.
 *
 * Symbols and include edges are all that cross file boundaries, and they are
 * cheap to keep: a thousand files cost a few megabytes this way, against a
 * couple of hundred for their syntax trees.
 */
export interface IndexedDocument {
  uri: string;
  symbols: Symbols;
  referencedUris: string[];
  resolvedIncludeLines?: Map<number, string>;
  assemblyConstants?: AssemblyConstants;
  macros: Map<string, MacroDefinition>;
  /** The platforms the file shows signs of being written for. */
  platforms?: Platform[];
}

/**
 * An open document, with the syntax tree kept alongside its symbols.
 *
 * Everything that needs the tree - formatting, folding, hover, completion -
 * works on the document the request names, which is open by definition.
 */
export interface ProcessedDocument extends IndexedDocument {
  document: TextDocument;
  parsed: ParsedFile;
  /** Macro, repeat and conditional nesting derived from `parsed`. */
  blocks: BlockStructure;
}

export type DocumentStore = Map<string, IndexedDocument>;

/** Backwards-compatible alias for the store type. */
export type ProcessedDocumentStore = DocumentStore;

export function isProcessed(
  doc: IndexedDocument | undefined,
): doc is ProcessedDocument {
  return doc !== undefined && "parsed" in doc;
}

// Shared across processor instances, without retaining closed document objects.
const referenceUpdates = new WeakMap<IndexedDocument, symbol>();

interface PendingIndex {
  update: symbol;
  result: Promise<IndexedDocument | undefined>;
}

// Disk reads still in progress, shared across processor instances so the
// workspace scan and an opened document's includes can wait on the same one.
const pendingIndexes = new WeakMap<Context, Map<string, PendingIndex>>();

function pendingIndexesFor(ctx: Context): Map<string, PendingIndex> {
  let pending = pendingIndexes.get(ctx);
  if (!pending) {
    pending = new Map();
    pendingIndexes.set(ctx, pending);
  }
  return pending;
}

export default class DocumentProcessor {
  constructor(protected readonly ctx: Context) {}

  /**
   * Process an open document, keeping its syntax tree.
   *
   * Files it includes are indexed rather than processed: they are needed for
   * resolution, not for editing, until one of them is opened in its own right.
   */
  async process(document: TextDocument): Promise<ProcessedDocument> {
    this.ctx.logger.log("processDocument: " + document.uri);
    const previous = this.ctx.store.get(document.uri);
    const update = Symbol();
    this.ctx.documentUpdates.set(document.uri, update);

    const text = document.getText();
    const parsed = parseFile(text);
    // What an `iif` makes conditional is what the rest of the server looks at.
    expandInlineStatements(parsed);
    const blocks = parseBlocks(parsed);

    const processed: ProcessedDocument = {
      uri: document.uri,
      document,
      parsed,
      blocks,
      symbols: processSymbols(
        document.uri,
        parsed,
        blocks,
        text,
        symbolsCaseSensitive(this.ctx.config),
      ),
      referencedUris: [],
      platforms: platformEvidence(parsed),
      assemblyConstants: analyzeConditionals(
        parsed,
        blocks,
        configFor(this.ctx, document.uri),
        undefined,
        false,
      ),
      macros: collectMacroDefinitions(
        parsed,
        blocks,
        text,
        symbolsCaseSensitive(this.ctx.config),
      ),
    };

    this.ctx.store.set(document.uri, processed);
    this.refreshSymbolKinds(previous, processed);

    await this.resolveReferences(processed, update, previous?.referencedUris);

    return processed;
  }

  /**
   * Read and index a file, keeping only what resolution needs.
   *
   * Returns the existing entry when the file is already open, so indexing
   * never discards a syntax tree that something is using.
   */
  async index(uri: string): Promise<IndexedDocument | undefined> {
    const existing = this.ctx.store.get(uri);
    if (isProcessed(existing)) {
      return existing;
    }

    const update = Symbol();
    this.ctx.documentUpdates.set(uri, update);
    const pending = pendingIndexesFor(this.ctx);
    const result = this.readAndIndex(uri, update, existing);
    pending.set(uri, { update, result });
    try {
      return await result;
    } finally {
      if (pending.get(uri)?.update === update) pending.delete(uri);
    }
  }

  /**
   * Index a file unless it is already known, waiting on a read already under
   * way rather than starting another.
   *
   * A second read of the same file would supersede the first, which then
   * gives up without storing anything. Something waiting on the first, such as
   * an opened document resolving its includes, would go on without the file
   * even though nothing about it had changed.
   */
  async ensureIndexed(uri: string): Promise<IndexedDocument | undefined> {
    for (;;) {
      if (this.ctx.store.has(uri)) {
        return this.ctx.store.get(uri);
      }
      const pending = pendingIndexesFor(this.ctx).get(uri);
      if (!pending || this.ctx.documentUpdates.get(uri) !== pending.update) {
        return this.index(uri);
      }
      await pending.result;
      // A newer read, from a change on disk, superseded that one.
      const next = pendingIndexesFor(this.ctx).get(uri);
      if (!next || next === pending) {
        return this.ctx.store.get(uri);
      }
    }
  }

  private async readAndIndex(
    uri: string,
    update: symbol,
    existing: IndexedDocument | undefined,
  ): Promise<IndexedDocument | undefined> {
    const document = await readDocumentFromUri(uri);
    // A later open, close, disk change or deletion wins over this disk read.
    if (this.ctx.documentUpdates.get(uri) !== update) {
      return this.ctx.store.get(uri);
    }
    if (!document) {
      this.remove(uri);
      return undefined;
    }

    const text = document.getText();
    const parsed = parseFile(text);
    expandInlineStatements(parsed);
    const blocks = parseBlocks(parsed);

    const indexed: IndexedDocument = {
      uri,
      symbols: processSymbols(
        uri,
        parsed,
        blocks,
        text,
        symbolsCaseSensitive(this.ctx.config),
      ),
      referencedUris: [],
      platforms: platformEvidence(parsed),
      assemblyConstants: analyzeConditionals(
        parsed,
        blocks,
        configFor(this.ctx, document.uri),
        undefined,
        false,
      ),
      macros: collectMacroDefinitions(
        parsed,
        blocks,
        text,
        symbolsCaseSensitive(this.ctx.config),
      ),
    };

    this.ctx.store.set(uri, indexed);
    this.refreshSymbolKinds(existing, indexed);

    await this.resolveReferences(indexed, update, existing?.referencedUris);
    return indexed;
  }

  /** Release editor text immediately, then rebuild symbols from the saved file. */
  async close(uri: string): Promise<void> {
    this.ctx.documentUpdates.delete(uri);
    if (this.ctx.store.delete(uri)) this.ctx.scheduleSemanticTokensRefresh?.();
    await this.index(uri);
  }

  /** Remove disk-backed data; an open editor remains authoritative. */
  remove(uri: string, preserveOpen = true): void {
    if (preserveOpen && isProcessed(this.ctx.store.get(uri))) {
      return;
    }
    this.ctx.documentUpdates.delete(uri);
    if (this.ctx.store.delete(uri)) this.ctx.scheduleSemanticTokensRefresh?.();
    for (const document of this.ctx.store.values()) {
      referenceUpdates.delete(document);
      document.referencedUris = document.referencedUris.filter(
        (ref) => ref !== uri,
      );
    }
  }

  /**
   * Reconnect includes after files appear, disappear, or change their incdirs.
   *
   * Returns whether any document's includes resolved differently.
   */
  async refreshIncludes(): Promise<boolean> {
    let changed = false;
    for (const document of Array.from(this.ctx.store.values())) {
      if (document.symbols.includes.length) {
        const before = document.referencedUris;
        await this.resolveReferences(
          document,
          this.ctx.documentUpdates.get(document.uri),
        );
        if (!sameMembers(before, document.referencedUris)) {
          changed = true;
        }
      }
    }
    return changed;
  }

  /**
   * Resolve includes again until they settle.
   *
   * Where vasm finds an include depends on the main source it is assembled
   * from, and a file indexed before the file that includes it has none yet.
   * Each pass can reveal further main sources, so repeat while anything
   * changes, up to a bound in case two resolutions keep undoing each other.
   */
  async settleIncludes(maxPasses = 8): Promise<void> {
    for (let pass = 0; pass < maxPasses; pass++) {
      if (!(await this.refreshIncludes())) {
        return;
      }
    }
  }

  private async resolveReferences(
    document: IndexedDocument,
    update: symbol | undefined,
    previousReferences = document.referencedUris,
  ): Promise<void> {
    const referenceUpdate = Symbol();
    referenceUpdates.set(document, referenceUpdate);
    const includeLines = await resolveIncludeLines(document.uri, this.ctx);
    const resolved = [...new Set(includeLines.values())];
    if (
      referenceUpdates.get(document) !== referenceUpdate ||
      this.ctx.store.get(document.uri) !== document ||
      this.ctx.documentUpdates.get(document.uri) !== update
    ) {
      return;
    }
    document.referencedUris = resolved;
    document.resolvedIncludeLines = includeLines;
    await Promise.all(resolved.map((uri) => this.ensureIndexed(uri)));
    if (
      resolved.length !== previousReferences.length ||
      resolved.some((uri, index) => uri !== previousReferences[index])
    ) {
      this.ctx.scheduleSemanticTokensRefresh?.();
    }
  }

  private refreshSymbolKinds(
    previous: IndexedDocument | undefined,
    next: IndexedDocument,
  ) {
    const refresh = this.ctx.scheduleSemanticTokensRefresh;
    if (!refresh) return;
    const definitions = next.symbols.definitions;
    const before = previous?.symbols.definitions;
    if (definitions.size !== (before?.size ?? 0)) {
      refresh();
      return;
    }
    for (const [key, definition] of definitions) {
      if (before?.get(key)?.type !== definition.type) {
        refresh();
        return;
      }
    }
  }
}

function sameMembers(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item) => b.includes(item));
}

/** Definitions by lower-cased name; where a name is defined twice, the later wins. */
function collectMacroDefinitions(
  parsed: ParsedFile,
  blocks: BlockStructure,
  text: string,
  caseSensitive: boolean,
): Map<string, MacroDefinition> {
  const definitions = new Map<string, MacroDefinition>();
  for (const definition of collectDefinitions(
    parsed,
    text.split(/\r?\n/g),
    blocks,
  ))
    definitions.set(symbolKey(definition.name, caseSensitive), definition);
  return definitions;
}

/**
 * Process every document again, for a setting that changes what every document
 * yields, such as whether symbol names keep their case. Open documents are
 * processed from what the editor holds; the rest are read again from disk.
 */
export async function reprocessAll(ctx: Context): Promise<void> {
  const processor = new DocumentProcessor(ctx);
  for (const [uri, document] of Array.from(ctx.store)) {
    if (isProcessed(document)) await processor.process(document.document);
    else await processor.index(uri);
  }
}
