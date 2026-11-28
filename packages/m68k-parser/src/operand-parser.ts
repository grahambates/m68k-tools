import {
  type AddressRegister,
  type DataRegister,
  type FPUDataRegister,
  type OperandNode,
  type ExpressionNode,
  type ParserResult,
  type MemoryIndirectNode,
  type DataRegisterNode,
  type AddressRegisterNode,
  type SpecialRegisterNode,
  type FPUDataRegisterNode,
  type FPUControlRegisterNode,
  type SymbolNode,
  type MacroParameterNode,
  type SizeNode,
  type Location,
  type UnknownNode,
  type StringLiteralNode,
  type SizedSymbolNode,
} from "./types.js";
import { parseExpression } from "./expression-parser.js";
import {
  isAddressRegister,
  isDataRegister,
  isSpecialRegister,
  isFPUDataRegister,
  isFPUControlRegister,
  isRegister,
  isAddressSize,
  isSectionType,
  isMemoryType,
} from "./syntax.js";
import {
  tokenizeOperand,
  type OperandToken,
  type OperandTokenType,
} from "./operand-tokenizer.js";
import {
  expectedToken,
  unclosedBracket,
  unclosedParen,
  malformedIndexedAddressing,
  malformedMemoryIndirect,
  invalidScaleFactor,
  malformedBitfield,
  unclosedBrace,
  missingScaleFactor,
  invalidBaseRegister,
  invalidIdentifier,
  type ParseError,
  invalidIndexSize,
  createError,
} from "./parse-error.js";
import { parseMacroParameter } from "./macro-utils.js";
import { isInterpolated, isValidIdentifier } from "./tokenizer-utils.js";

/**
 * Find the index of a character in `text` that sits outside any parentheses,
 * brackets or braces, ignoring anything inside a quoted string.
 * Returns -1 when there is none.
 */
function indexOfTopLevel(text: string, char: string): number {
  let depth = 0;
  let quote: string | null = null;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (depth === 0 && ch === char) {
      return i;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === "(" || ch === "[" || ch === "{") {
      depth++;
    } else if (ch === ")" || ch === "]" || ch === "}") {
      depth--;
    }
  }
  return -1;
}

/**
 * Whether the `[` opening `text` (which starts with `([`) closes on a `]`
 * followed by `,` or `)`, as memory indirect addressing requires. Otherwise
 * the brackets group part of an expression. An unclosed bracket still counts,
 * so the memory indirect parser can report it.
 */
function isMemoryIndirectBracket(text: string): boolean {
  const close = indexOfTopLevel(text.slice(2), "]");
  if (close < 0) return true;
  const after = text.slice(2 + close + 1).trimStart();
  return after.startsWith(",") || after.startsWith(")");
}

/**
 * Helper to create a register node from a register name
 */
function createRegisterNode(
  name: string,
  loc: Location,
):
  | DataRegisterNode
  | AddressRegisterNode
  | SpecialRegisterNode
  | FPUDataRegisterNode
  | FPUControlRegisterNode {
  const register = name.toLowerCase();

  if (isDataRegister(register)) {
    return {
      type: "data-register",
      register,
      loc,
    };
  } else if (isAddressRegister(register)) {
    return {
      type: "address-register",
      register,
      loc,
    };
  } else if (isSpecialRegister(register)) {
    return {
      type: "special-register",
      register,
      loc,
    };
  } else if (isFPUDataRegister(register)) {
    return {
      type: "fpu-data-register",
      register,
      loc,
    };
  } else if (isFPUControlRegister(register)) {
    return {
      type: "fpu-control-register",
      register,
      loc,
    };
  }

  // Default to address register for unknown
  // This shouldn't happen because we only call this with already matched strings
  return {
    type: "address-register",
    register: register as AddressRegister,
    loc,
  };
}

/**
 * Helper to create an address register, symbol, or macro parameter node
 * Used for addressing modes where the register can be dynamic
 * Returns error if a data register is provided (not allowed as base register)
 */
function createAddressRegisterOrSymbolNode(
  name: string,
  loc: Location,
): {
  node: AddressRegisterNode | SymbolNode | MacroParameterNode;
  error?: ParseError;
} {
  // Check if it's a macro parameter
  const macroPar = parseMacroParameter(name, loc);
  if (macroPar) {
    return { node: macroPar };
  }

  const lower = name.toLowerCase();

  // Check if it's a data register - not allowed as base register
  if (isDataRegister(lower)) {
    return {
      node: {
        type: "symbol",
        name,
        ...(isInterpolated(name) ? { interpolated: true } : {}),
        loc,
      },
      error: invalidBaseRegister(name, loc),
    };
  }

  // Check if it's a valid address register
  if (isAddressRegister(lower)) {
    return {
      node: {
        type: "address-register",
        register: lower as AddressRegister,
        loc,
      },
    };
  }

  // Check if it's a valid identifier before treating as symbol
  if (!isValidIdentifier(name)) {
    return {
      node: {
        type: "symbol",
        name,
        ...(isInterpolated(name) ? { interpolated: true } : {}),
        loc,
      },
      error: invalidIdentifier(name, loc, "base register position"),
    };
  }

  // Treat as symbol
  return {
    node: {
      type: "symbol",
      name,
      ...(isInterpolated(name) ? { interpolated: true } : {}),
      loc,
    },
  };
}

/**
 * Helper to parse index register with optional size and scale factor
 * Format: Rn or Rn.size or Rn.size*scale or Rn*scale or \1 or \<param>
 * Returns the register, size, and scale factor (as expression)
 */
/**
 * Check whether `text` names an index register (`Dn`/`An`/`sp`, optionally with
 * a `.w`/`.l` size and a `*scale`) rather than a displacement expression.
 * Used to tell `([An],Xn,od)` apart from `([An],od)`.
 */
function isIndexSpec(text: string): boolean {
  const regText = text.match(/^[^*.]+/)?.[0]?.trim() ?? "";
  if (!regText) return false;
  if (parseMacroParameter(regText, { start: 0, end: 0 })) return true;
  return (
    isDataRegister(regText.toLowerCase()) ||
    isAddressRegister(regText.toLowerCase())
  );
}

function parseIndexSpec(
  text: string,
  loc: Location,
): {
  register:
    | DataRegisterNode
    | AddressRegisterNode
    | SymbolNode
    | MacroParameterNode
    | UnknownNode;
  size?: SizeNode | MacroParameterNode | UnknownNode;
  scaleFactor?: ExpressionNode;
  errors: ParseError[];
} {
  // Text up to first '*', '.' or end
  const regText = text.match(/^[^*.]+/)?.[0] ?? "";
  const regLoc: Location = {
    start: loc.start,
    end: loc.start + regText.length,
    line: loc.line,
  };
  let pos = regText.length;

  let registerNode:
    DataRegisterNode | AddressRegisterNode | SymbolNode | MacroParameterNode;

  // Try to match macro parameter first: \1, \@, \<name>, etc.
  const macroParam = parseMacroParameter(regText, regLoc);
  if (macroParam) {
    registerNode = macroParam;
  } else {
    // Try register name
    const regMatch = /^([ad][0-7]|sp)/i.exec(regText);
    if (regMatch) {
      registerNode = createRegisterNode(regText, regLoc) as
        DataRegisterNode | AddressRegisterNode;
    } else if (isValidIdentifier(regText)) {
      // A name here is normally a register alias established with `equr`, as
      // in `(sin,x)`. Resolving it needs a symbol table the parser does not
      // have, so it is reported as a symbol and left for the caller to check,
      // matching how a name in the base register position is treated.
      registerNode = {
        type: "symbol",
        name: regText,
        ...(isInterpolated(regText) ? { interpolated: true } : {}),
        loc: regLoc,
      };
    } else {
      // Not a register, alias or macro parameter
      return {
        register: {
          type: "unknown",
          loc: regLoc,
        },
        errors: [
          malformedIndexedAddressing(
            `Invalid index register format '${text}'`,
            loc,
          ),
        ],
      };
    }
  }

  let size: SizeNode | MacroParameterNode | UnknownNode | undefined;
  let scaleFactor: ExpressionNode | undefined;
  const errors: ParseError[] = [];

  // Check for size after dot
  if (text[pos] === ".") {
    pos++; // skip dot
    // Find the size part (up to * or end)
    const sizeMatch = /^([wl]|\\[^*\s]+|\w+)/i.exec(text.substring(pos));
    if (sizeMatch) {
      const indexSizeResult = createAddressSizeNode(sizeMatch[1], {
        start: loc.start + pos,
        end: loc.start + pos + sizeMatch[1].length,
        line: loc.line,
      });
      if (indexSizeResult.errors) {
        errors.push(...indexSizeResult.errors);
      }
      size = indexSizeResult.value;
      pos += sizeMatch[1].length;
    }
  }

  // Check for scale factor after *
  if (text[pos] === "*") {
    pos++; // skip *
    const scaleExpr = text.substring(pos);
    const scaleLoc: Location = {
      start: loc.start + pos,
      end: loc.start + pos + scaleExpr.length,
      line: loc.line,
    };
    if (scaleExpr) {
      const { value: scaleNode } = parseExpression(scaleExpr, scaleLoc);
      scaleFactor = scaleNode;
    } else {
      // Missing scale factor after *
      errors.push(missingScaleFactor(scaleLoc));
    }
  }

  return { register: registerNode, size, scaleFactor, errors };
}

/**
 * Validate scale factor if it's a numeric literal
 * Returns error if it's a literal but not 1, 2, 4, or 8
 */
function validateScaleFactor(
  scaleFactor: ExpressionNode | undefined,
): ParseError | undefined {
  if (!scaleFactor) return undefined;

  // Only validate if it's a numeric literal
  if (scaleFactor.type === "numeric-literal") {
    const value = scaleFactor.value;
    if (![1, 2, 4, 8].includes(value)) {
      return invalidScaleFactor(value.toString(), scaleFactor.loc);
    }
  }

  // Non-literal expressions are allowed (will be validated at runtime)
  return undefined;
}

/**
 * Helper to create a size node or macro parameter node
 * Used for index sizes and address sizes that can be dynamic
 */
function createAddressSizeNode(
  name: string,
  loc: Location,
): ParserResult<SizeNode | MacroParameterNode | UnknownNode> {
  // Check if it's a macro parameter
  const macroPar = parseMacroParameter(name, loc);
  if (macroPar) {
    return {
      value: macroPar,
      errors: [],
    };
  }

  const size = name.toLowerCase();

  // Check if it's a valid size
  if (isAddressSize(size)) {
    return {
      value: {
        type: "size",
        size,
        loc,
      },
      errors: [],
    };
  }

  // Invalid
  return {
    value: {
      type: "unknown",
      loc,
    },
    errors: [invalidIndexSize(name, loc)],
  };
}

/**
 * OperandToken-based parser for memory indirect addressing: ([bd,An,Rn.s*scale],od)
 * Returns ParseResult with detailed error information
 */
function parseMemoryIndirect(
  text: string,
  loc: Location,
): ParserResult<MemoryIndirectNode | UnknownNode> {
  const { tokens, errors } = tokenizeOperand(text);
  let pos = 0;

  // If tokenizer had errors, return them
  if (errors.length > 0) {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors,
    };
  }

  function current(): OperandToken {
    return tokens[pos] || tokens[tokens.length - 1];
  }

  function consume(expected?: OperandTokenType): OperandToken {
    const token = current();
    if (expected && token.type !== expected) {
      return token; // Let caller handle the error
    }
    pos++;
    return token;
  }

  // Parse expressions from tokens (collect until comma/bracket/paren/EOF)
  function parseExpressionFromTokens(stopAt: OperandTokenType[]): string {
    let expr = "";
    while (current().type !== "eof" && !stopAt.includes(current().type)) {
      const token = consume();
      expr += token.value;
    }
    return expr.trim();
  }

  // Memory indirect must start with ( followed by [
  if (current().type !== "lparen") {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        expectedToken(["("], { start: loc.start, end: loc.start + 1 }, text[0]),
      ],
    };
  }
  const openParen = consume();

  if (current().type !== "lbracket") {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        expectedToken(
          ["["],
          {
            start: loc.start + current().position,
            end: loc.start + current().position + current().value.length,
          },
          current().value,
        ),
      ],
    };
  }
  const openBracket = consume();

  // Parse inner content: can be bd, An, Rn.s*scale in various combinations
  let baseDisplacement: ExpressionNode | undefined;
  let baseDisplacementSize: "w" | "l" | undefined;
  let outerDisplacementSize: "w" | "l" | undefined;
  let baseRegister: AddressRegisterNode | SymbolNode | undefined;
  const isBaseRegister = (text: string) =>
    isAddressRegister(text.toLowerCase()) || text.toLowerCase() === "pc";
  const baseNode = (text: string): AddressRegisterNode | SymbolNode =>
    text.toLowerCase() === "pc"
      ? { type: "symbol", name: "pc", loc }
      : (createRegisterNode(text, loc) as AddressRegisterNode);
  let indexRegister:
    | DataRegisterNode
    | AddressRegisterNode
    | SymbolNode
    | MacroParameterNode
    | UnknownNode
    | undefined;
  let indexSize: SizeNode | MacroParameterNode | UnknownNode | undefined;
  let scaleFactor: ExpressionNode | undefined;

  const innerParts: string[] = [];
  let currentPart = "";

  // Collect parts separated by commas
  while (current().type !== "rbracket" && current().type !== "eof") {
    if (current().type === "comma") {
      if (currentPart.trim()) {
        innerParts.push(currentPart.trim());
      }
      currentPart = "";
      consume("comma");
    } else {
      currentPart += current().value;
      consume();
    }
  }
  if (currentPart.trim()) {
    innerParts.push(currentPart.trim());
  }

  if (current().type !== "rbracket") {
    errors.push(
      unclosedBracket({
        start: loc.start + openBracket.position,
        end: loc.start + openBracket.position + 1,
      }),
    );
  } else {
    consume("rbracket");
  }

  // Parse the inner parts
  if (innerParts.length === 1) {
    // [An] or [bd]
    const part = innerParts[0];
    if (isBaseRegister(part)) {
      baseRegister = baseNode(part);
    } else {
      const bdResult = parseDisplacement(part, loc);
      if (bdResult.errors) {
        errors.push(...bdResult.errors);
      }
      baseDisplacement = bdResult.value;
      baseDisplacementSize = bdResult.size;
    }
  } else if (innerParts.length === 2) {
    // [bd,An] or [An,Rn.s*scale]
    const first = innerParts[0];
    const second = innerParts[1];

    const firstIsBaseReg = isBaseRegister(first);

    // Calculate precise location of 'second' (after first comma in brackets)
    const bracketIndex = text.indexOf("[");
    const commaInBracket = text.indexOf(",", bracketIndex);
    const secondStart = text.indexOf(second, commaInBracket + 1);
    const secondEnd = secondStart + second.length;
    const secondLoc: Location = {
      start: loc.start + secondStart,
      end: loc.start + secondEnd,
      line: loc.line,
    };

    const indexSpec = parseIndexSpec(second, secondLoc);
    if (indexSpec.errors) {
      errors.push(...indexSpec.errors);
    }

    if (firstIsBaseReg) {
      // [An,Rn.s*scale]
      baseRegister = baseNode(first);
      indexRegister = indexSpec.register;
      indexSize = indexSpec.size;
      scaleFactor = indexSpec.scaleFactor;

      // Validate scale factor if it's a literal
      const scaleError = validateScaleFactor(scaleFactor);
      if (scaleError) {
        errors.push(scaleError);
      }
    } else {
      // [bd,An]
      const bdResult = parseDisplacement(first, loc);
      if (bdResult.errors) {
        errors.push(...bdResult.errors);
      }
      baseDisplacement = bdResult.value;
      baseDisplacementSize = bdResult.size;
      if (isBaseRegister(second)) {
        baseRegister = baseNode(second);
      }
    }
  } else if (innerParts.length === 3) {
    // [bd,An,Rn.s*scale]
    const bd = innerParts[0];
    const an = innerParts[1];
    const idx = innerParts[2];

    const bdResult = parseDisplacement(bd, loc);
    if (bdResult.errors) {
      errors.push(...bdResult.errors);
    }
    baseDisplacement = bdResult.value;
    baseDisplacementSize = bdResult.size;
    if (isBaseRegister(an)) {
      baseRegister = baseNode(an);
    }

    // Calculate precise location of idx (after second comma in brackets)
    const bracketIndex = text.indexOf("[");
    const firstComma = text.indexOf(",", bracketIndex);
    const secondComma = text.indexOf(",", firstComma + 1);
    const idxStart = text.indexOf(idx, secondComma + 1);
    const idxEnd = idxStart + idx.length;
    const idxLoc: Location = {
      start: loc.start + idxStart,
      end: loc.start + idxEnd,
      line: loc.line,
    };

    const indexSpec = parseIndexSpec(idx, idxLoc);
    // Check for parseIndexSpec error first
    if (indexSpec.errors) {
      errors.push(...indexSpec.errors);
    }

    indexRegister = indexSpec.register;
    indexSize = indexSpec.size;
    scaleFactor = indexSpec.scaleFactor;

    // Validate scale factor if it's a literal
    const scaleError = validateScaleFactor(scaleFactor);
    if (scaleError) {
      errors.push(scaleError);
    }
  }

  // Anything after the ] is the outer index register and/or the outer
  // displacement: ],Xn.size*scale,od)  or  ],od)
  let outerDisplacement: ExpressionNode | undefined;
  let indexPosition: "pre" | "post" | undefined = indexRegister
    ? "pre"
    : undefined;

  const outerParts: string[] = [];
  while (current().type === "comma") {
    consume("comma");
    outerParts.push(parseExpressionFromTokens(["comma", "rparen", "eof"]));
  }

  // The first part after the ] is the index register when it names one,
  // otherwise everything there is the outer displacement:
  // ([a0],d0.l,12) -> postindexed by d0.l, od 12; ([a0],12) -> od 12
  if (outerParts.length > 0 && isIndexSpec(outerParts[0])) {
    const outerIndex = outerParts.shift() as string;
    const outerIndexStart = text.indexOf(outerIndex, text.indexOf("]"));
    const indexSpec = parseIndexSpec(outerIndex, {
      start: loc.start + outerIndexStart,
      end: loc.start + outerIndexStart + outerIndex.length,
      line: loc.line,
    });
    if (indexSpec.errors) {
      errors.push(...indexSpec.errors);
    }
    if (indexRegister) {
      // The brackets already supplied an index; a memory indirect operand
      // has one index register, either preindexed or postindexed.
      errors.push(
        malformedMemoryIndirect(
          "Memory indirect has both a preindex and a postindex register",
          loc,
        ),
      );
    }
    indexRegister = indexSpec.register;
    indexSize = indexSpec.size;
    scaleFactor = indexSpec.scaleFactor;
    indexPosition = "post";

    const scaleError = validateScaleFactor(scaleFactor);
    if (scaleError) {
      errors.push(scaleError);
    }
  }

  const outerPart = outerParts.filter(Boolean).join(",");
  if (outerPart) {
    const odResult = parseDisplacement(outerPart, loc);
    if (odResult.errors) {
      errors.push(...odResult.errors);
    }
    outerDisplacement = odResult.value;
    outerDisplacementSize = odResult.size;
  }

  // Must end with )
  if (current().type !== "rparen") {
    errors.push(
      unclosedParen({
        start: loc.start + openParen.position,
        end: loc.start + openParen.position + 1,
      }),
    );
  } else {
    consume("rparen");
  }

  return {
    value: {
      type: "memory-indirect",
      loc,
      baseDisplacement,
      baseDisplacementSize,
      baseRegister,
      indexRegister,
      indexSize,
      scaleFactor,
      outerDisplacement,
      outerDisplacementSize,
      indexPosition,
    },
    errors,
  };
}

/**
 * OperandToken-based parser for indexed addressing: disp(base,index.size*scale)
 * Handles both address register and PC relative with index
 */
function parseDisplacement(
  text: string,
  loc: Location,
): ParserResult<ExpressionNode> & { size?: "w" | "l" } {
  const match = /\.(w|l)$/i.exec(text.trimEnd());
  if (!match) return parseExpression(text, loc);
  const expression = text.slice(0, match.index);
  return {
    ...parseExpression(expression, {
      ...loc,
      end: loc.start + expression.length,
    }),
    size: match[1].toLowerCase() as "w" | "l",
  };
}

function parseIndexedAddressing(
  text: string,
  loc: Location,
): ParserResult<OperandNode> {
  const { tokens, errors } = tokenizeOperand(text);
  let pos = 0;

  // If tokenizer had errors, return them
  if (errors.length > 0) {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors,
    };
  }

  function current(): OperandToken {
    return tokens[pos] || tokens[tokens.length - 1];
  }

  function consume(): OperandToken {
    const token = current();
    pos++;
    return token;
  }

  // Collect displacement before opening paren (if any).
  //
  // The register group is the last balanced parenthesised group, found by
  // walking back from the closing paren, because the displacement can contain
  // parens of its own: `(W+32)/8(a0,d0.w)`.
  let openIndex = -1;
  {
    let depth = 0;
    for (let i = tokens.length - 1; i >= 0; i--) {
      const type = tokens[i].type;
      if (type === "rparen") {
        depth++;
      } else if (type === "lparen") {
        depth--;
        if (depth === 0) {
          openIndex = i;
          break;
        }
      }
    }
  }

  let displacement = "";
  while (
    pos !== openIndex &&
    current().type !== "lparen" &&
    current().type !== "eof"
  ) {
    displacement += current().value;
    consume();
  }
  while (pos < openIndex) {
    displacement += current().value;
    consume();
  }
  displacement = displacement.trim();

  if (current().type !== "lparen") {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        expectedToken(
          ["("],
          {
            start: loc.start + current().position,
            end: loc.start + current().position + current().value.length,
          },
          current().value,
        ),
      ],
    };
  }
  const openParen = consume();

  // Collect parts separated by commas inside parens
  const parts: string[] = [];
  let currentPart = "";

  while (current().type !== "rparen" && current().type !== "eof") {
    if (current().type === "comma") {
      if (currentPart.trim()) {
        parts.push(currentPart.trim());
      }
      currentPart = "";
      consume();
    } else {
      currentPart += current().value;
      consume();
    }
  }
  if (currentPart.trim()) {
    parts.push(currentPart.trim());
  }

  if (current().type !== "rparen") {
    errors.push(
      unclosedParen({
        start: loc.start + openParen.position,
        end: loc.start + openParen.position + 1,
      }),
    );
  } else {
    consume();
  }

  // Parse based on number of parts
  if (parts.length === 2) {
    // (base,index.size*scale) or disp(base,index.size*scale)
    const baseReg = parts[0];
    const indexPart = parts[1];

    // Parse index: d1.w*2, a2.l*4, d1*(foo+1), etc.
    const commaEnd = text.indexOf(",", openParen.position) + 1;
    const indexPartStart = commaEnd + text.slice(commaEnd).search(/\S/);
    const indexSpec = parseIndexSpec(indexPart, {
      start: loc.start + indexPartStart,
      end: loc.start + indexPartStart + indexPart.length,
      line: loc.line,
    });
    if (indexSpec.errors) {
      errors.push(...indexSpec.errors);
    }

    // Validate scale factor if it's a literal
    const scaleError = validateScaleFactor(indexSpec.scaleFactor);
    if (scaleError) {
      errors.push(scaleError);
    }

    // Parse displacement and check for errors
    let dispResult: ReturnType<typeof parseDisplacement> | undefined;
    if (displacement) {
      dispResult = parseDisplacement(displacement, {
        start: loc.start,
        end: loc.start + displacement.length,
        line: loc.line,
      });
      if (dispResult.errors) {
        errors.push(...dispResult.errors);
      }
    }

    // Check if PC relative or address register
    if (baseReg.toLowerCase() === "pc") {
      return {
        value: {
          type: "pc-relative-index",
          loc,
          displacement: dispResult?.value,
          displacementSize: dispResult?.size,
          indexRegister: indexSpec.register,
          indexSize: indexSpec.size,
          scaleFactor: indexSpec.scaleFactor,
        },
        errors,
      };
    }
    // Accept any base register, including macro parameters and symbols.
    // Positioned from the paren that was actually consumed rather than the
    // first one in the text, which belongs to the displacement in forms like
    // `(W+32)/8(a0,d0.w)`.
    const parenEnd = openParen.position + 1;
    const basePartStart = parenEnd + text.slice(parenEnd).search(/\S/);
    const baseRegLoc: Location = {
      start: loc.start + basePartStart,
      end: loc.start + basePartStart + baseReg.length,
      line: loc.line,
    };

    const baseRegResult = createAddressRegisterOrSymbolNode(
      baseReg,
      baseRegLoc,
    );
    if (baseRegResult.error) {
      errors.push(baseRegResult.error);
    }

    return {
      value: {
        type: "address-register-indirect-index",
        loc,
        displacement: dispResult?.value,
        displacementSize: dispResult?.size,
        baseRegister: baseRegResult.node,
        indexRegister: indexSpec.register,
        indexSize: indexSpec.size,
        scaleFactor: indexSpec.scaleFactor,
      },
      errors,
    };
  } else if (parts.length === 3) {
    // (disp,base,index.size*scale)
    const disp = parts[0];
    const baseReg = parts[1];
    const indexPart = parts[2];

    const firstCommaIndex = text.indexOf(",");
    const secondCommaIndex = text.indexOf(",", firstCommaIndex + 1);

    const indexSpec = parseIndexSpec(indexPart, {
      start: loc.start + secondCommaIndex + 1,
      end: loc.start + secondCommaIndex + 1 + indexPart.length,
      line: loc.line,
    });
    if (indexSpec.errors) {
      errors.push(...indexSpec.errors);
    }

    // Validate scale factor if it's a literal
    const scaleError = validateScaleFactor(indexSpec.scaleFactor);
    if (scaleError) {
      errors.push(scaleError);
    }

    // Parse displacement and check for errors
    const dispResult = parseDisplacement(disp, {
      start: loc.start + 1,
      end: loc.start + 1 + disp.length,
      line: loc.line,
    });
    if (dispResult.errors) {
      errors.push(...dispResult.errors);
    }

    if (baseReg === "pc") {
      return {
        value: {
          type: "pc-relative-index",
          loc,
          displacement: dispResult.value,
          displacementSize: dispResult.size,
          indexRegister: indexSpec.register,
          indexSize: indexSpec.size,
          scaleFactor: indexSpec.scaleFactor,
        },
        errors,
      };
    }
    // Accept any base register, including macro parameters and symbols
    const baseRegResult = createAddressRegisterOrSymbolNode(baseReg, {
      start: loc.start + firstCommaIndex + 1,
      end: loc.start + secondCommaIndex,
      line: loc.line,
    });
    if (baseRegResult.error) {
      errors.push(baseRegResult.error);
    }

    return {
      value: {
        type: "address-register-indirect-index",
        loc,
        displacement: dispResult.value,
        displacementSize: dispResult.size,
        baseRegister: baseRegResult.node,
        indexRegister: indexSpec.register,
        indexSize: indexSpec.size,
        scaleFactor: indexSpec.scaleFactor,
      },
      errors,
    };
  }

  errors.push(
    malformedIndexedAddressing(`Invalid indexed addressing format`, loc),
  );
  return {
    value: {
      type: "unknown",
      loc,
    },
    errors,
  };
}

/**
 * Check whether `text` can be one half of a register pair: a register, a
 * macro parameter, or a `(Rn)` / `(Rn)+` indirect for cas2. Colons also show up
 * in operands that aren't register pairs (AmigaDOS paths such as `df0:file`),
 * so both halves have to look the part before we treat `a:b` as a pair.
 */
function isRegisterPairMember(text: string): boolean {
  if (isRegister(text.toLowerCase())) return true;
  if (parseMacroParameter(text, { start: 0, end: 0 })) return true;
  return /^\(\s*[a-z0-9_.\\@]+\s*\)\+?$/i.test(text);
}

/**
 * Parse a bitfield offset or width, which is either a data register holding the
 * value at runtime (`{d2:d3}`) or a constant expression (`{4:8}`).
 */
function parseBitfieldPart(
  text: string,
  loc: Location,
  errors: ParseError[],
): DataRegisterNode | ExpressionNode {
  if (isDataRegister(text.toLowerCase())) {
    return createRegisterNode(text, loc) as DataRegisterNode;
  }
  const result = parseExpression(text, loc);
  errors.push(...result.errors);
  return result.value;
}

/**
 * OperandToken-based parser for bitfield specifications: {offset:width}
 */
function parseBitfield(text: string, loc: Location): ParserResult<OperandNode> {
  const { tokens, errors: errors } = tokenizeOperand(text);
  let pos = 0;

  // If tokenizer had errors, return them
  if (errors.length > 0) {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors,
    };
  }

  function current(): OperandToken {
    return tokens[pos] || tokens[tokens.length - 1];
  }

  function consume(): OperandToken {
    const token = current();
    pos++;
    return token;
  }

  // Must start with {
  if (current().type !== "lbrace") {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        expectedToken(
          ["{"],
          { start: loc.start, end: loc.start + current().value.length },
          current().value,
        ),
      ],
    };
  }
  const openBrace = consume();

  // Collect offset part (until : or })
  let offsetPart = "";
  while (
    current().type !== "colon" &&
    current().type !== "rbrace" &&
    current().type !== "eof"
  ) {
    offsetPart += current().value;
    consume();
  }
  offsetPart = offsetPart.trim();

  if (!offsetPart) {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [malformedBitfield("Bitfield offset cannot be empty", loc)],
    };
  }

  const offset = parseBitfieldPart(offsetPart, loc, errors);
  let width: DataRegisterNode | ExpressionNode | undefined;

  // Check for width (after colon)
  if (current().type === "colon") {
    consume(); // eat the :

    let widthPart = "";
    while (current().type !== "rbrace" && current().type !== "eof") {
      widthPart += current().value;
      consume();
    }
    widthPart = widthPart.trim();

    if (widthPart) {
      width = parseBitfieldPart(widthPart, loc, errors);
    }
  }

  // Must end with }
  if (current().type !== "rbrace") {
    errors.push(
      unclosedBrace({
        start: loc.start + openBrace.position,
        end: loc.start + openBrace.position + 1,
      }),
    );
  } else {
    consume();
  }

  return {
    value: {
      type: "bitfield",
      loc,
      offset,
      width,
    },
    errors,
  };
}

const registerListPattern =
  /^(([ad][0-7]|sp)(-([ad][0-7]|sp))?)(\/(([ad][0-7]|sp)(-([ad][0-7]|sp))?))*$/i;

/**
 * The registers a data and address register list names, such as
 * `d0-d7/a0-a6`, each once and in MOVEM mask order, or undefined if the text
 * is not such a list. Ranges follow vasm (see `expandRegisterRange`).
 */
export function parseRegisterList(
  text: string,
): (DataRegister | AddressRegister)[] | undefined {
  const trimmed = text.trim();
  if (!registerListPattern.test(trimmed)) {
    return;
  }
  const registers = new Set(
    trimmed.split("/").flatMap((spec) => expandRegisterRange(spec.trim())),
  );
  return registerListOrder.filter((register) => registers.has(register));
}

/** Registers in MOVEM mask order: D0-D7, then A0-A7. */
const registerListOrder = [
  "d0",
  "d1",
  "d2",
  "d3",
  "d4",
  "d5",
  "d6",
  "d7",
  "a0",
  "a1",
  "a2",
  "a3",
  "a4",
  "a5",
  "a6",
  "a7",
] as const;

/**
 * Expand a register range into individual registers, such as `d0-d7`.
 *
 * As in vasm, a range runs through the registers in MOVEM mask order, D0-D7
 * then A0-A7, so it may span both kinds: `d0-a6` is D0-D7 and A0-A6. The ends
 * may come in either order, and `sp` is A7.
 */
function expandRegisterRange(spec: string): (DataRegister | AddressRegister)[] {
  const ordinal = (name: string) =>
    (registerListOrder as readonly string[]).indexOf(
      name === "sp" ? "a7" : name,
    );
  const [first, last = first] = spec
    .toLowerCase()
    .split("-")
    .map((name) => ordinal(name.trim()));
  if (first < 0 || last < 0) {
    return [];
  }
  return registerListOrder.slice(
    Math.min(first, last),
    Math.max(first, last) + 1,
  );
}

/**
 * Expand an FPU register range (e.g., "fp0-fp7") into individual registers
 */
function expandFPURegisterRange(spec: string): FPUDataRegister[] {
  const rangeMatch = /^fp(\d+)-fp(\d+)$/i.exec(spec.toLowerCase());
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1]);
    const end = parseInt(rangeMatch[2]);

    const registers: FPUDataRegister[] = [];
    for (let i = start; i <= end && i <= 7; i++) {
      registers.push(("fp" + i) as FPUDataRegister);
    }
    return registers;
  }

  // Not a range, just return single register if valid
  const lower = spec.toLowerCase();
  if (isFPUDataRegister(lower)) {
    return [lower as FPUDataRegister];
  }

  return [];
}

/**
 * Where a quoted string starting at the beginning of `text` ends, a doubled
 * quote inside being one quote character, or undefined if it is not closed.
 */
function quotedStringEnd(text: string): number | undefined {
  const quote = text[0];
  for (let i = 1; i < text.length; i++) {
    if (text[i] !== quote) continue;
    if (text[i + 1] === quote) i++;
    else return i;
  }
  return undefined;
}

/**
 * Whether an operand is a string literal in its own right. One that is closed
 * before the end of the operand is the start of an expression instead, such as
 * `'A'+1`. A string never closed is one still, as it always was.
 */
const isStringLiteral = (text: string) => {
  if (text.startsWith("<")) return true;
  if (!text.startsWith('"') && !text.startsWith("'")) return false;
  const end = quotedStringEnd(text);
  return end === undefined || end === text.length - 1;
};

function parseStringLiteral(
  text: string,
  loc: Location,
): ParserResult<StringLiteralNode> {
  const quote = text.startsWith("<") ? ("<>" as const) : (text[0] as '"' | "'");
  const endQuote = quote === "<>" ? ">" : quote;
  const hasEndQuote = text.endsWith(endQuote);
  const raw = hasEndQuote ? text.slice(1, -1) : text.slice(1);
  // A doubled quote is the quote character itself.
  const content = quote === "<>" ? raw : raw.replaceAll(quote + quote, quote);

  return {
    value: {
      type: "string-literal",
      loc,
      quote,
      content,
    },
    errors: [],
  };
}

/**
 * Parse an operand string and determine its type (addressing mode)
 * @param text - The operand string to parse
 * @param start - Start position in the original line
 * @param end - End position in the original line
 * @param context - Operand context
 * @param lineNumber - Optional 1-indexed line number for location tracking
 * @returns Object with operand node and optional error
 */
export function parseOperand(
  text: string,
  loc: Location,
  context: {
    operandIndex: number;
    mnemonic: string;
    mnemonicType: "instruction" | "directive" | "macro" | "macro-parameter";
  },
): ParserResult<OperandNode> {
  const lower = text.toLowerCase();

  // String literals: "text", 'text', <text>
  if (isStringLiteral(text)) {
    return parseStringLiteral(text, loc);
  }

  // Special cases based on context:

  // String or filename without quotes
  if (
    context.mnemonic === "printt" ||
    (["include", "incdir", "incbin"].includes(context.mnemonic) &&
      context.operandIndex === 0)
  ) {
    return {
      value: {
        type: "string-literal",
        loc,
        content: text,
      },
      errors: [],
    };
  }

  // Section
  if (context.mnemonic === "section") {
    if (context.operandIndex === 1 && isSectionType(lower)) {
      return {
        value: {
          type: "section-type",
          loc,
          sectionType: lower,
        },
        errors: [],
      };
    }
    if (context.operandIndex === 2 && isMemoryType(lower)) {
      return {
        value: {
          type: "memory-type",
          loc,
          memoryType: lower,
        },
        errors: [],
      };
    }
  }

  // Opt
  if (context.mnemonic === "opt") {
    let option = lower;
    let mode: "enable" | "disable" | undefined;
    if (text.endsWith("+")) {
      option = option.slice(0, -1);
      mode = "enable";
    } else if (text.endsWith("-")) {
      option = option.slice(0, -1);
      mode = "disable";
    }
    return {
      value: {
        type: "opt-option",
        loc,
        option,
        mode,
      },
      errors: [],
    };
  }

  // Macro parameter: \1, \@, \<name>, etc.
  const macroPar = parseMacroParameter(text, loc);
  if (macroPar) {
    return {
      value: macroPar,
      errors: [],
    };
  }

  // cargs [#<offset>,]<symbol1>[.<size1>][,<symbol2>[.<size2>]]...
  if (context.mnemonic === "cargs") {
    if (context.operandIndex === 0 && text.startsWith("#")) {
      const exprLoc = { start: loc.start + 1, end: loc.end, line: loc.line };
      const { value, errors } = parseExpression(text.slice(1), exprLoc);
      return { value: { type: "immediate", loc, value }, errors };
    }
    return parseSizedSymbol(text, loc);
  }

  // For directives use value type
  // Don't check any more addressing modes
  if (context.mnemonicType === "directive") {
    const { value, errors } = parseExpression(text, loc);
    return {
      value: {
        type: "value",
        loc,
        value,
      },
      errors,
    };
  }

  // Addressing modes:

  // Bitfield specification (68020+): <ea>{offset:width}, or {offset:width} on
  // its own. The braces are a suffix on an effective address, e.g. d0{4:8},
  // $dff180{0:8}, (a0){d2:d3}.
  const braceIndex = indexOfTopLevel(text, "{");
  if (braceIndex >= 0) {
    const basePart = text.slice(0, braceIndex).trim();
    const bitfieldResult = parseBitfield(text.slice(braceIndex), {
      start: loc.start + braceIndex,
      end: loc.end,
      line: loc.line,
    });

    if (!basePart || bitfieldResult.value.type !== "bitfield") {
      return bitfieldResult;
    }

    const baseResult = parseOperand(
      basePart,
      { start: loc.start, end: loc.start + basePart.length, line: loc.line },
      context,
    );

    return {
      value: { ...bitfieldResult.value, loc, base: baseResult.value },
      errors: [...baseResult.errors, ...bitfieldResult.errors],
    };
  }

  // Register pair (68020+): Dh:Dl and Dr:Dq for the 64-bit mulu.l/muls.l/
  // divu.l/divs.l/divul.l/divsl.l forms, and Dc1:Dc2 / (Rn1):(Rn2) for cas2.
  const colonIndex = indexOfTopLevel(text, ":");
  const pairFirst = colonIndex > 0 ? text.slice(0, colonIndex).trim() : "";
  const pairSecond = colonIndex > 0 ? text.slice(colonIndex + 1).trim() : "";
  if (
    pairFirst &&
    pairSecond &&
    isRegisterPairMember(pairFirst) &&
    isRegisterPairMember(pairSecond)
  ) {
    const firstText = pairFirst;
    const secondText = pairSecond;
    const secondStart = text.indexOf(secondText, colonIndex + 1);

    const firstResult = parseOperand(
      firstText,
      { start: loc.start, end: loc.start + firstText.length, line: loc.line },
      context,
    );
    const secondResult = parseOperand(
      secondText,
      {
        start: loc.start + secondStart,
        end: loc.start + secondStart + secondText.length,
        line: loc.line,
      },
      context,
    );

    return {
      value: {
        type: "register-pair",
        loc,
        first: firstResult.value,
        second: secondResult.value,
      },
      errors: [...firstResult.errors, ...secondResult.errors],
    };
  }

  // Register
  if (isRegister(lower)) {
    return {
      value: createRegisterNode(lower, loc),
      errors: [],
    };
  }

  // Immediate: #value
  if (text.startsWith("#")) {
    const exprText = text.slice(1);
    const exprLoc: Location = {
      start: loc.start + 1,
      end: loc.end,
      line: loc.line,
    };
    if (isStringLiteral(exprText)) {
      const { value, errors } = parseStringLiteral(exprText, exprLoc);
      return {
        value: {
          type: "immediate",
          loc,
          value,
        },
        errors,
      };
    }
    const { value, errors } = parseExpression(exprText, exprLoc);
    return {
      value: {
        type: "immediate",
        loc,
        value,
      },
      errors,
    };
  }

  // Register list: d0-d7/a0-a6, d0-a6 or d0/d1/a0 (used in movem, etc.)
  const registers = parseRegisterList(text);
  if (registers) {
    // Split by / to get individual register specs
    const raw = text.split("/").map((r) => r.trim().toLowerCase());

    return {
      value: {
        type: "register-list",
        loc,
        raw,
        registers,
      },
      errors: [],
    };
  }

  // FPU register list: fp0-fp7 or fp0/fp1/fp2 (used in fmovem)
  const fpuRegisterListMatch =
    /^fp[0-7](-fp[0-7])?(\/fp[0-7](-fp[0-7])?)*$/i.exec(text);
  if (fpuRegisterListMatch) {
    // Split by / to get individual FPU register specs
    const raw = text.split("/").map((r) => r.trim().toLowerCase());

    // Expand all ranges into individual FPU registers
    const registers: FPUDataRegister[] = [];
    for (const spec of raw) {
      registers.push(...expandFPURegisterRange(spec));
    }

    return {
      value: {
        type: "fpu-register-list",
        loc,
        raw,
        registers,
      },
      errors: [],
    };
  }

  // Bitfield specification (68020+): {offset:width} or {offset}
  if (text.startsWith("{")) {
    return parseBitfield(text, loc);
  }

  // Memory indirect addressing (68020+): ([bd,An,Rn.s*scale],od) or ([bd,An],od) or ([An],od)
  // The brackets end the indirect part, so a `]` followed by more expression,
  // as in `([a+b]*2,a0)`, is a bracketed displacement instead.
  if (text.startsWith("([") && isMemoryIndirectBracket(text)) {
    return parseMemoryIndirect(text, loc);
  }

  // Address register indirect with pre-decrement: -(An)
  const preDecMatch = /^-\(([a-z0-9_.\\@]+)\)$/i.exec(text);
  if (preDecMatch) {
    const baseRegResult = createAddressRegisterOrSymbolNode(preDecMatch[1], {
      start: loc.start + 2,
      end: loc.end - 1,
      line: loc.line,
    });

    return {
      value: {
        type: "address-register-indirect-predec",
        loc,
        register: baseRegResult.node,
      },
      errors: baseRegResult.error ? [baseRegResult.error] : [],
    };
  }

  // Address register indirect with post-increment: (An)+
  const postIncMatch = /^\(([a-z0-9_.\\@]+)\)\+$/i.exec(text);
  if (postIncMatch) {
    const baseRegResult = createAddressRegisterOrSymbolNode(postIncMatch[1], {
      start: loc.start + 1,
      end: loc.end - 2,
      line: loc.line,
    });

    return {
      value: {
        type: "address-register-indirect-postinc",
        loc,
        register: baseRegResult.node,
      },
      errors: baseRegResult.error ? [baseRegResult.error] : [],
    };
  }

  // Address register indirect with displacement (displacement inside parens): (disp,an) or (disp,pc)
  // Check this first before indexed addressing to distinguish (disp,An) from (An,Rn)
  // Pattern: parentheses with comma, where second part is an ADDRESS register or PC (not data register)
  const dispInParensMatch = /^\(([^,)]+),\s*(a[0-7]|sp|pc)\s*\)$/di.exec(text);
  if (dispInParensMatch) {
    const displacement = dispInParensMatch[1];
    const register = dispInParensMatch[2].toLowerCase();

    const {
      value: dispNode,
      errors,
      size: displacementSize,
    } = parseDisplacement(displacement, {
      start: loc.start + 1,
      end: loc.start + 1 + displacement.length,
      line: loc.line,
    });

    // PC relative without index: (disp,pc)
    if (register === "pc") {
      return {
        value: {
          type: "pc-relative",
          loc,
          displacement: dispNode,
          displacementSize,
        },
        errors,
      };
    }

    // Address register indirect with displacement: (disp,an)
    const regResult = createAddressRegisterOrSymbolNode(register, {
      start: loc.start + (dispInParensMatch.indices?.[2][0] ?? 0),
      end: loc.start + (dispInParensMatch.indices?.[2][1] ?? 0),
      line: loc.line,
    });
    if (regResult.error) errors.push(regResult.error);

    return {
      value: {
        type: "address-register-indirect-displacement",
        loc,
        displacement: dispNode,
        displacementSize,
        register: regResult.node,
      },
      errors,
    };
  }

  // Displacement inside parens where the register is not a literal address
  // register: `(vposr+1,\1)` or `(8,\1)`. Only when the first part is a
  // compound expression rather than a bare name. A macro parameter can
  // become a base register, so keep an index spec such as `\1.w` in index
  // position in `(\2,\1.w)` and let assembly check the substituted registers.
  const dispInParensExpr = /^\(([^,)]+),\s*([^,)\s]+)\s*\)$/di.exec(text);
  const firstPart = dispInParensExpr?.[1].trim();
  if (
    dispInParensExpr &&
    firstPart !== undefined &&
    !isValidIdentifier(firstPart) &&
    !(parseMacroParameter(firstPart, loc) && isIndexSpec(dispInParensExpr[2]))
  ) {
    const displacement = dispInParensExpr[1];
    const register = dispInParensExpr[2];

    const {
      value: dispNode,
      errors,
      size: displacementSize,
    } = parseDisplacement(displacement, {
      start: loc.start + 1,
      end: loc.start + 1 + displacement.length,
      line: loc.line,
    });

    const regLoc: Location = {
      start: loc.start + (dispInParensExpr.indices?.[2][0] ?? 0),
      end: loc.start + (dispInParensExpr.indices?.[2][1] ?? 0),
      line: loc.line,
    };
    const regResult = createAddressRegisterOrSymbolNode(register, regLoc);
    if (regResult.error) errors.push(regResult.error);

    return {
      value: {
        type: "address-register-indirect-displacement",
        loc,
        displacement: dispNode,
        displacementSize,
        register: regResult.node,
      },
      errors,
    };
  }

  // Address register indirect with index: disp(base,index.size*scale) or (base,index.size*scale)
  // Also handles PC relative with index: disp(pc,index.size*scale) or (pc,index.size*scale)
  // Check for indexed addressing pattern (has comma-separated parts with at least one being a register)
  // The displacement may itself be parenthesised, as in `(W+32)/8(a0,d0.w)`,
  // so the leading group allows parens and the greedy match anchors on the
  // final group. Memory indirect and `(disp,An)` are both handled above, so
  // they cannot be caught here.
  const hasIndexedPattern =
    /^(.*)\(([^,()]+),(.+)\)$/i.test(text) ||
    /^\(([^,)]+),\s*([^,)]+),\s*(.+)\)$/i.test(text);

  if (hasIndexedPattern) {
    return parseIndexedAddressing(text, loc);
  }

  // Address register indirect with displacement: disp(an) or PC relative: disp(pc)
  // Note: This should NOT match if there's a comma inside parens (that's indexed addressing)
  const dispMatch = /^(.*[^+\-/|~&,.])?\(([a-z0-9_.,\\@]+)\)$/di.exec(text);
  if (dispMatch) {
    const displacement = dispMatch[1];
    const register = dispMatch[2];

    // Check for empty register (e.g., "( )" after trimming)
    if (!register) {
      return {
        value: {
          type: "unknown",
          loc,
        },
        errors: [
          malformedIndexedAddressing(
            "Empty parentheses - missing register in indirect addressing",
            loc,
          ),
        ],
      };
    }

    // PC relative without index
    if (register === "pc") {
      const {
        value: dispExpr,
        errors,
        size: displacementSize,
      } = parseDisplacement(displacement || "0", loc);
      return {
        value: {
          type: "pc-relative",
          loc,
          displacement: dispExpr,
          displacementSize,
        },
        errors,
      };
    }

    // Calculate precise location of the register (inside parentheses).
    // The register sits in the final group, so anchor on that rather than the
    // first paren, which may belong to the displacement as in `(W+32)/8(a0)`.
    const parenIndex = text.lastIndexOf("(");
    const registerLoc: Location = {
      start: loc.start + parenIndex + 1,
      end: loc.start + parenIndex + 1 + register.length,
      line: loc.line,
    };

    // Simple address register indirect: (an) with no displacement
    if (!displacement) {
      return {
        value: {
          type: "address-register-indirect",
          loc,
          register: createAddressRegisterOrSymbolNode(register, registerLoc)
            .node,
        },
        errors: [],
      };
    }

    // Address register indirect with displacement
    const {
      value: dispExpr,
      errors,
      size: displacementSize,
    } = parseDisplacement(displacement, loc);

    const regResult2 = createAddressRegisterOrSymbolNode(register, registerLoc);
    if (regResult2.error) errors.push(regResult2.error);

    return {
      value: {
        type: "address-register-indirect-displacement",
        loc,
        displacement: dispExpr,
        displacementSize,
        register: regResult2.node,
      },
      errors,
    };
  }

  // Absolute address with .w or .l suffix label.w, $1000.w
  const absoluteWithSizeMatch = /^(.+)\.(w|l)$/di.exec(text);
  if (absoluteWithSizeMatch) {
    const { value: addrExpr, errors } = parseExpression(
      absoluteWithSizeMatch[1],
      {
        start: loc.start + (absoluteWithSizeMatch.indices?.[1][0] ?? 0),
        end: loc.start + (absoluteWithSizeMatch.indices?.[1][1] ?? 0),
        line: loc.line,
      },
    );
    const addressSizeResult = createAddressSizeNode(absoluteWithSizeMatch[2], {
      start: loc.start + (absoluteWithSizeMatch.indices?.[2][0] ?? 0),
      end: loc.start + (absoluteWithSizeMatch.indices?.[2][1] ?? 0),
      line: loc.line,
    });
    if (addressSizeResult.errors) {
      errors.push(...addressSizeResult.errors);
    }
    return {
      value: {
        type: "absolute-address",
        loc,
        address: addrExpr,
        addressSize: addressSizeResult.value,
      },
      errors,
    };
  }

  // Check for empty parentheses: label() or ()
  if (/\(\s*\)/.test(text)) {
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        malformedIndexedAddressing(
          "Empty parentheses - missing register in indirect addressing",
          loc,
        ),
      ],
    };
  }

  // Check for unclosed parentheses/brackets/braces
  const openParens = (text.match(/\(/g) || []).length;
  const closeParens = (text.match(/\)/g) || []).length;
  const openBrackets = (text.match(/\[/g) || []).length;
  const closeBrackets = (text.match(/\]/g) || []).length;

  if (openParens > closeParens) {
    const parenPos = text.indexOf("(");
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        unclosedParen({
          start: loc.start + parenPos,
          end: loc.start + parenPos + 1,
        }),
      ],
    };
  }

  if (openBrackets > closeBrackets) {
    const bracketPos = text.indexOf("[");
    return {
      value: {
        type: "unknown",
        loc,
      },
      errors: [
        unclosedBracket({
          start: loc.start + bracketPos,
          end: loc.start + bracketPos + 1,
        }),
      ],
    };
  }

  // Everything else is treated as an expression (symbols, constants, arithmetic, etc.)
  // This includes: labels, complex expressions like "offset+4", arithmetic, etc.
  const { value: expr, errors: exprErrors } = parseExpression(text, loc);

  if (context.mnemonicType === "macro") {
    // Use value type for macros
    return {
      value: {
        type: "value",
        loc,
        value: expr,
      },
      errors: exprErrors,
    };
  }
  // For instructions use absolute addresses
  return {
    value: {
      type: "absolute-address",
      loc,
      address: expr,
    },
    errors: exprErrors,
  };
}

/**
 * A symbol with an optional size extension, as in the operands of `cargs`.
 * As in vasm, the name ends at the first dot after its first character, so
 * that `.loc.l` names the local `.loc`, and the extension must be one of
 * `.b`, `.w` or `.l`.
 */
function parseSizedSymbol(
  text: string,
  loc: Location,
): ParserResult<SizedSymbolNode | UnknownNode> {
  const dot = text.indexOf(".", 1);
  const name = dot < 0 ? text : text.slice(0, dot);
  const nameLoc = {
    start: loc.start,
    end: loc.start + name.length,
    line: loc.line,
  };

  if (!isValidIdentifier(name)) {
    return {
      value: { type: "unknown", loc },
      errors: [invalidIdentifier(name, nameLoc, "cargs")],
    };
  }

  const symbol: SymbolNode = { type: "symbol", loc: nameLoc, name };
  if (isInterpolated(name)) symbol.interpolated = true;
  const node: SizedSymbolNode = { type: "sized-symbol", loc, symbol };
  if (dot < 0) return { value: node, errors: [] };

  const sizeText = text.slice(dot + 1);
  const sizeLoc = { start: loc.start + dot + 1, end: loc.end, line: loc.line };
  const size = sizeText.toLowerCase();
  if (size === "b" || size === "w" || size === "l") {
    node.size = { type: "size", loc: sizeLoc, size };
    return { value: node, errors: [] };
  }
  node.size = { type: "unknown", loc: sizeLoc };
  return {
    value: node,
    errors: [
      createError("UNEXPECTED_TOKEN", `Invalid size '.${sizeText}'`, sizeLoc, {
        expected: ["b", "w", "l"],
        got: sizeText,
        hint: "cargs sizes are .b, .w (2 bytes) or .l (4 bytes)",
      }),
    ],
  };
}
