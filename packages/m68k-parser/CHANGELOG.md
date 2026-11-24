# m68k-parser

## 2.5.0

### Minor Changes

- 990d1a3: Show hover documentation for the instruction a line is encoded as, chosen by its operands: `cmp.w d0,a0` documents CMPA, `add.w #1,(a0)` ADDI and `cmp (a0)+,(a1)+` CMPM, and condition-code synonyms such as `dbra` now find their documentation. Forms with a reference page of their own are documented on their own, so `move.w d0,ccr` shows MOVE to CCR, with its condition codes and addressing modes, rather than every MOVE form; likewise MOVE from CCR, to and from SR, MOVE USP, and ANDI, ORI and EORI to CCR and SR. The general EORI documentation no longer shows the EORI to SR description and condition codes, and ORI to CCR is documented as a byte operation, as vasm requires. `m68k-parser` adds `encodedInstruction(name, modes)` for this selection.
- 2b4a610: Evaluate `rs`, `so` and `fo` offsets on hover and in conditional assembly, following `rsreset`, `rsset`, `clrso`, `setso`, `clrfo`, `setfo` and the `__RS`, `__SO` and `__FO` counters, with the even alignment vasm applies under `-devpac` or `-align`. A constant defined in terms of one that comes later, such as `A equ B*2` above `B equ 3`, is resolved as vasm resolves it: on hover, and in conditions once the later constant is defined. `evaluateConstant` in `m68k-parser` now asks its resolver for built-in symbols such as `__RS`, which stay unknown when the resolver has no value for them.

## 2.4.1

### Patch Changes

- ec5f8f8: Refresh conditional diagnostics when an include changes. Use vasm's ELIF and ELSEIF semantics in the linter and keep conditions undecided when a definition only appears in an inactive or unconfirmed branch.
- 3c5a786: Accept macro parameters in indexed address operands such as `(\2,\1.w)`, including separate substitutions for index size and scale.
- ea0abe9: Dim conditional assembly branches when the condition can be resolved from known source values. Recognise `elif` as an alternative in conditional blocks.

## 2.4.0

### Minor Changes

- a680b39: Add `labelKind`, which classifies what a line's label defines: a `position` in the program, an `offset` (`rs`, `so`, `fo`), an `equate` (`equ`, `=`, `set`, `equr`, `reg` and similar) or a `macro` name.

### Patch Changes

- a680b39: Labels defined with `so` or `fo` no longer start a new local-label scope, matching `rs` and vasm. Previously a `.local` label after `FIELD so.w 1` was tied to `FIELD` rather than the routine containing it, which could misreport unused or unresolved local labels in the linter and break go-to-definition in the language server. The outline now also lists `so` and `fo` labels as offsets.

## 2.3.0

### Minor Changes

- a913499: Register lists with ranges that span data and address registers, such as `d0-a6` in `movem.l d0-a6,-(sp)`, expand as vasm assembles them: through D0-D7 then A0-A7, with the ends in either order. They previously expanded to no registers. Lists may also name `sp`, and each register is listed once, in MOVEM mask order. The new `parseRegisterList` export expands such a list from text.

## 2.2.0

### Minor Changes

- 0c999d9: Parse square brackets as expression grouping, as the Asm-One family of assemblers (AsmPro, TRASH'M-One) allows: `moveq #[end-start]/2-1,d7`, `ds.b [SIZE]*4` and `(base+[8+4]*4,a4)`. vasm rejects this form, so it is an extension beyond the vasm dialect. A group must close with its own kind of bracket. Memory indirect addressing is unaffected: an operand starting `([` is memory indirect when the `]` is followed by `,` or `)`, and a bracketed displacement such as `([a+b]*2,a0)` otherwise.

  Read a hex or octal number after a complete operand as a positional comment, as in `EPG_au = EPG_ab+1 $1d` or `dc.w 1 $1c`. It used to be taken as more of the expression and reported as an error. `%` still continues the expression, since it is also the modulo operator.

## 2.1.0

### Minor Changes

- a8034b3: Know about vasm's `-esc`. `escapeSequences` joins `.m68krc.json` (and `m68k-lint.json`, and `m68k.escapeSequences` in editor settings); an `-esc` among the vasm arguments is read as the option, and the assembly server passes `-esc` to vasm when it is set. With it, a backslash in a string is read as vasm does: `\n \r \t \b \e \f`, `\\ \" \'`, up to three octal digits (`\101`) and `\x` with up to two hex digits are one element each, so string data is shorter than it is written. `m68k-parser` gains `decodeStringEscapes`, and `directiveSize` takes `escapeSequences`; the linter's alignment analysis and 68kcounter's `parse` use it. Sequences checked against vasm's own output; `\a` and `\v` are not supported by it.
- 84eb9ee: Evaluate expressions as vasm does. Values are now 32-bit signed, so `$ffffffff` is -1 (and less than 5), a product that overflows wraps, and results agree with the assembler where they used to differ, most visibly in comparisons and shifts of large values; a `move.l #$ffffffff,d0` is now seen as fitting `moveq #-1`. Character constants are evaluated (`'A'` is 65, `'AB'` is `$4142`, up to four characters), with backslash escapes read when `escapeSequences` is set. Checked against vasm's output for the operator precedence table and several thousand generated expressions; the remaining differences are chains of unary operators, which vasm rejects, and a chain of comparisons starting with `<=` or `>=`, which vasm evaluates unlike its own documentation.
- 2483db0: `iif` now keeps the statement it makes conditional. `ParsedLine.inlineStatement` is that statement parsed as a line of its own, with locations in the `iif` line, so `iif DEBUG move.w d0,d1` has its `move`, its `.w` and its operands, where only the operands and the condition were kept before. The condition still ends at the first blank, as in vasm. 68kcounter counts the statement, with its size and timing, as it would on a line of its own. `expandInlineStatements` turns each `iif` line in a parsed file into the statement it makes conditional, keeping the label, comment and condition, for tools that read a line's mnemonic and operands.
- 530995e: Add `directiveSize`, the number of bytes a `dc`, `dcb` or `ds` directive emits (and `db`, `dw`, `dl` and `blk`), which the counter and the linter each worked out for themselves. It returns undefined rather than a guess when the length is not known, such as a count that is not a known number. Without a size these directives take a word, and every character of a string counts as written, so `"a\n"` is three bytes.
- ca3b18b: Add macro expansion. `collectMacroDefinitions` finds the macro definitions in a file, named either by label (`Name: macro`) or by operand (`macro Name`). `expandMacro` expands a call by substituting its arguments into the body as text and parsing each resulting line, following calls to other macros with depth and recursion limits. `substituteMacroParameters` and `macroInvocation` are the building blocks. A parameter the call did not supply is empty, as in an assembler. Handles `\0`-`\9`, `\a`-`\z`, `\?n`, `\#`, `\.`, `\+`, `\-`, `\@`, `NARG` and `CARG`, and traces each substituted span back to the argument it came from through nested calls. The caller supplies the lookup for definitions, so it works for one file, a file and its includes, or a whole project.
- 530995e: Add shared classification helpers that the formatter, language server, linter and 68kcounter each kept their own copy of. `isLocalLabelName` and `bareLocalName` say what spelling makes a label local, and `analyzeLocalLabelScopes` ties each local label to the global label whose routine it is in (a label that only defines a symbol, or sits in a macro body or conditional block, does not start a routine). `addressingMode` names the addressing mode of an operand. `canonicalConditionMnemonic` reads `HS`, `LO` and `DBRA` as `CC`, `CS` and `DBF`, and `addressRegisterForm` gives `MOVEA`, `ADDA`, `SUBA` and `CMPA` for the generic spellings. `sectionTypeNames`, `isSectionDirective` and `isBlockDirective` describe sections and blocks.
- 530995e: Export the structural syntax-tree walker (`walkLine`, `walkFile`, `childNodes`, `lineNodes`, `descendants`, `isAstNode`, `AstNode`) and range helpers (`locationAsRange`, `containsPosition`, `containsRange`, `isBeforeOrEqual`, with `TextPosition` and `TextRange`), which the formatter and the assembly language server each carried an identical copy of. The range types are structurally the same as the language server protocol's, so either is accepted, and the parser takes no dependency on a language server library.
- 3d61532: Keep symbol case by default, as vasm does. `Foo` and `foo` are different symbols unless the assembler was given `-nocase`; the linter used to treat every name as case-insensitive, so two symbols differing only in case merged into one, giving a false conflict for constants, hiding unused labels, and letting a branch to `.Loop` land on `.loop`. Constants, labels, local labels and macros now keep their case throughout, and instruction, directive and register names are still matched without regard to case.

  A project assembled with `-nocase` says so: `caseSensitive: false` in `m68k-lint.json`, or in the assembly server's config, which also follows a `-nocase` among the vasm arguments when the setting is unset. 68kcounter's `parse` takes `{ caseSensitive: false }`. The assembly server re-reads every document when the setting changes. `m68k-parser` gains `symbolKey`, and `analyzeLocalLabelScopes` takes the option. Macro names in 68kcounter and the assembly server, which used to ignore case, now keep it like other symbols. `opt c-` in the source is not read yet.

### Patch Changes

- 2daedf1: Parse a quoted string that is followed by operators as the expression it is. `#'A'+1`, `ds.b 'A'+1` and `if 'A'=65` used to become a single string whose text ran on to the end of the operand (`A'+1`), losing the operator and any value. A string closed before the end of the operand now starts an expression; one that fills the operand is a string as before. A doubled quote inside a string (`"a""b"`, `'it''s'`) is now one quote character, as vasm reads it, so `dc.b "a""b"` is three bytes, not four.
- 2daedf1: Fixes found by checking against a real vasm. `trap #n` is two bytes in 68kcounter, not four. `movea.w #$8000,a0` (and other unsigned word values from `$8000` to `$ffff`) is suggested as `lea -32768.w,a0`, since vasm rejects `lea $8000.w`. In `dc.w`, `dc.l` and other sizes wider than a byte, a string is one character constant, so `dc.w "ab"` is one word and `dc.l "abcd"` one long, not one element per character; only `dc.b` counts characters.

## 2.0.0

### Major Changes

- f77f9fc: Require Node.js 22.15.1 or later for Node packages and VS Code 1.101 or later for
  extensions. Builds and releases now come from the shared m68k-tools workspace.
  Existing npm and Marketplace identities are preserved.

### Minor Changes

- 0ea9bcc: Preserve explicit word/long base and outer displacement widths in the operand AST, and use them when calculating instruction sizes and 68030/68040/68060 timing references.
- b86ae11: Expose expression parsing and constant evaluation from m68k-parser, and share the evaluator between the linter and counter. Counter expressions now follow vasm operator precedence and integer division instead of JavaScript expression semantics. Preserve zero-valued assignments, reject malformed expressions, and remove the counter's direct expression-eval dependency.

  Match vasm Motorola-syntax boolean results (-1 for true comparisons and logical binary operations, 1 for unary logical negation).

### Patch Changes

- ade45b3: Add 68030 instruction-cache and average no-cache timing estimates from Motorola's manual, preserving reads/prefetches/writes. Support CPU selection through library options, CLI, machine directives and extension defaults. Share cached-CPU lookup construction with 68020 while retaining separate timing data. Resolve full-format and pre/post-indexed memory-indirect timing costs from displacement sizes, including MOVE destinations. Preserve PC bases in parsed memory-indirect operands. Leave unresolved encodings untimed and document estimation assumptions. Label the extension's non-cached mode Uncached; the existing worst configuration value remains compatible.
- 555bafb: - `m68k-parser` now recognises the `db`, `dl`, `fopt` and `radix` directives, which were documented but missing from the directive list.
  - The assembly syntax grammar (`m68k-lsp`) now highlights floating-point literals, the full set of special/control and FPU registers, all built-in symbols (`__CPU`, `__VASM`, etc.), and no-operand directives used for trailing-comment detection (`endm`, `endif`, `else`, etc.). It also fixes the line-comment `*` rule to no longer swallow parenthesised, bracketed or braced expressions containing multiplication, and corrects macro-parameter escape highlighting to recognise single-letter parameters (`\a`).
