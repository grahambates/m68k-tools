# m68k-lint

## 2.6.0

### Minor Changes

- feec51b: Add `suspicious/address-word-immediate-sign-extension`, which warns when `cmpa.w`, `adda.w` or `suba.w` (or an unsized or generic spelling of them) takes an immediate of `$8000` to `$FFFF`. The immediate is sign-extended, so `cmpa.w #$C000,a0` compares with `$FFFFC000`, and vasm's optimiser reads such a value as written: by default it assembles `suba.w #$8000,a0` as `lea -32768(a0)`, the opposite of the instruction. `move usp,An` is no longer read as MOVEA by rules that match the address-register forms.
- c3a906b: Name the lint config `.m68klintrc.json`, like the shared `.m68krc.json`. `m68k-lint --init`, the interactive review and the language server's **Ignore this file** quick fix now create `.m68klintrc.json` when a project has no config, and update an existing one under either name. `m68k-lint.json` is still read; where a directory has both, `.m68klintrc.json` is used, and the CLI and language server warn that the other is ignored. `configFileNames` in `m68k-lint/project-config` lists `.m68klintrc.json` first, and `shadowedConfigFiles` names the files a config hides.
- c23a0b4: `correctness/amiga-custom-register-access` also checks the ECS and AGA registers whose direction is documented: reading one that can only be written, such as BPLCON3, BPLCON4, FMODE, BEAMCON0, DIWHIGH, the programmable sync registers or the UHRES registers, and writing DENISEID or HHPOSR, which can only be read. `correctness/amiga-dma-outside-chip-ram` also checks AGA's bitplane 7 and 8 pointers.
- a86c637: Processor names are read the same way everywhere: Motorola's part names, `mc68000`, `mc68020`, `mc68881` and so on (and `cpu32`), are the ones the settings, schemas and documentation use, and the number alone, `68020`, is accepted too, in any case. This covers `processors` in `.m68krc.json` and the lint config, the `m68k.processors` and `m68kLint.defaults.processors` editor settings, and `--cpu` in the linter and the counter. The counter's `68kcounter.defaultCpu` setting and `--cpu` now list `mc68000` and so on, as the other tools do; `68000` still works.

### Patch Changes

- Updated dependencies [990d1a3]
- Updated dependencies [2b4a610]
- Updated dependencies [a86c637]
  - m68k-parser@2.5.0
  - 68kcounter@5.2.0

## 2.5.3

### Patch Changes

- ec5f8f8: Refresh conditional diagnostics when an include changes. Use vasm's ELIF and ELSEIF semantics in the linter and keep conditions undecided when a definition only appears in an inactive or unconfirmed branch.
- Updated dependencies [ec5f8f8]
- Updated dependencies [3c5a786]
- Updated dependencies [ea0abe9]
  - m68k-parser@2.4.1

## 2.5.2

### Patch Changes

- a90b81e: Combining adjacent immediate `move.b`/`move.w` stores keeps named or computed values as a shifted OR, such as `#((C2P_G*4)<<16)|(C2P_G*4)`, rather than packing them into a literal.
- 31f1d1a: `move-immediate-via-scratch` can use a data register that is next written with a word or byte operation and only read at that size, rather than requiring the whole register to be dead.

## 2.5.1

### Patch Changes

- b325659: DIVU, DIVS, DIVUL and DIVSL are now known to set N, Z, V and C, so a condition such as BVS after a divide is read from the divide rather than an earlier instruction. `suspicious/condition-after-preserved-ccr` now only reports a condition carried across an instruction known to leave CCR alone, such as LEA, MOVEA or MOVEM, rather than any instruction the flag semantics do not yet describe.

## 2.5.0

### Minor Changes

- 5170da4: `optimization/unneeded-register-save` offers a safe fix: it trims the register list on the save and every matching restore together, or removes them all when nothing needs saving, keeping labels and comments. With one register left it uses MOVE, as a conditional fix where the flags MOVE sets may still be read, such as by a caller after the return. Word saves are still left to be fixed by hand, because their restore sign-extends.

  Suggestions can now rewrite several runs of lines at once through `Suggestion.edits`, applied together with the suggestion's own span or not at all, by `--fix`, interactive review and the language server's quick fixes, which carry one text edit per run.

### Patch Changes

- 364ee67: `correctness/amiga-custom-register-access` now recognises a custom register by its include name in a displacement when the base register's value is not known, including the offset-base form where the base points part way into the block, such as `clr.w bltamod(a6)` or `clr.w bltamod-C(a6)`.
- 830208b: `suspicious/dead-register-write` no longer reports a store through a postincrement or predecrement pointer, such as `clr.l (a2)+`, when the pointer is overwritten afterwards.
- Updated dependencies [a913499]
  - m68k-parser@2.3.0

## 2.4.0

### Minor Changes

- 5bdd2b3: Added `correctness/amiga-cross-section-pc-relative`, an error on the Amiga platform for a PC-relative reference such as `lea table(pc),a0`, or a branch, to a label this file defines in another section. Each section is a separate hunk, so vasm rejects the reference when writing an executable, and vlink when linking. The fix drops the `(pc)` and uses the absolute address. It is safe from code to data or BSS, and conditional between two code sections, or among data and BSS, which small code (`-sc`) or small data (`-sd`) linking would merge. BSR and BRA are fixed as JSR and JMP. Indexed forms such as `tab(pc,d0.w)`, Bcc and DBcc have no absolute equivalent, so they are reported with a suggested rewrite but no automatic fix. Sections are matched as vasm matches them, by name, type and memory attribute. The rule stays silent wherever the section cannot be worked out from the file: after an INCLUDE, ORG or OFFSET, after a macro that may switch sections, or after a conditional block whose arms end in different sections.
- a7640da: Added `correctness/amiga-dma-outside-chip-ram`, an error on the Amiga platform when a copper, audio, blitter, bitplane, sprite or disk DMA pointer is set to a label in a section that is not in chip RAM. It covers a long MOVE of `#label` into the pointer, or of a register loaded with `lea label,An`, `lea label(pc),An`, `move.l #label,Rn` or a copy of one, following the register back through the code before it. A section with no memory attribute is reported with high confidence: AmigaDOS loads it into fast RAM whenever there is any, so the code works on a chip-RAM-only machine and fails on an expanded one. An explicitly fast section is reported as certain. The suggestion names the section directive to change to a `_c` type. Pointers poked into a copper list, addresses computed at run time, and loads before a subroutine call or an opaque macro are not followed.

  The Amiga custom-register rules now also recognise the long names for pointer pairs, such as `COP1LC`, `AUD0LC`, `BLTDPT`, `BPL1PT` and `SPR0PT`, as well as the `H`/`L` halves.

- 9a9bb98: Added `suspicious/fallthrough-into-data`, a warning for code that can run straight on into DC, DS, DCB or INCBIN data in the same section, which would then be executed as instructions. Falling into word or long data is reported with low confidence, since that is how hand-assembled or self-modifying instructions are written, with a note on disabling the rule for the line when it is deliberate. A subroutine call followed by data is not reported, as that is the inline-argument idiom (`bsr Print` then `dc.b "text",0`).
- e228d52: Add suspicious/buffer-overrun for simple postincrement loops over contiguous data in any section. Detect excessive DBRA counts and inclusive end-pointer bounds that cross into instructions or beyond a known section end. Support DC/DS/DCB tables, internal labels, offset aliases and section reopenings without requiring known table contents or simulating loop iterations. Unknown output and incomplete source extents remain conservative; suggestions require manual review.
- 2df3b6c: Warn when a word division's packed quotient/remainder is used in long arithmetic, comparisons or address calculations without extracting the quotient. Intentional packed copies and stores remain accepted; suggestions require manual review.
- 7140d2a: Added `suspicious/section-fallthrough`, a warning for code that can run off the end of a section: the last instruction before a switch to another section is not a return, an unconditional branch or jump, or ILLEGAL. Where sections are placed is decided by the output format or linker, not the source order: in an Amiga executable each section is a separate hunk, so execution continues into whatever memory follows it, and a TOS program gathers all code sections ahead of the data, so it runs into the next code section instead of what the source shows next. Reopening the same section continues it and is not reported. The rule is silent where the section cannot be worked out, where the last line is a macro it cannot see into or is made conditional by IIF, and for unreachable code. A call that never returns, such as one to exit the program, cannot be told from one that does and is reported. The end of the file counts as the end of the program when the project index shows that no other file includes it, so a program with only one section is checked too; an included file, or one linted without a project, is not. After a TRAP the rule is silent, since that may be how the program exits (GEMDOS `Pterm0` is `trap #1`).

### Patch Changes

- 61b70dd: Explain unused CMP/TST flags by identifying nearby conditional instructions and the instructions that overwrite the flags they read. Include memory TST when such a conditional use is unambiguous, while preserving manual-only suggestions and conservative handling of calls, macros and control-flow joins.
- 5bdd2b3: Fixed suggestions that rewrite a single operand (`optimization/redundant-zero-displacement`, `portability/include-case` and `correctness/amiga-bit-mask-constant`) writing the line's label and trailing comment twice, so `lbl: move.l 0(a0),d0 ; c` was replaced with `lbl: lbl: move.l (a0),d0 ; c ; c`.
- Updated dependencies [0c999d9]
  - m68k-parser@2.2.0

## 2.3.0

### Minor Changes

- 317fd3e: Rules that combine values now keep an expression the author wrote, not just names. `addq.l #2+1,d0` followed by `addq.l #4,d0` becomes `addq.l #2+1+4,d0` rather than `#7`, and the same applies to consecutive shifts, bit operations, the halved form of `move-immediate-double-byte`, and `combine-address-adjustments`, which now also folds adjustments written with names or expressions (`lea 4*2+8(a0),a0`). A value made only of bare numbers still collapses to its total.
- d1e494e: Add `optimization/combine-address-adjustments`. Two consecutive constant adjustments of the same address register (`addq`, `subq`, `adda`, `suba`, or `lea d(An),An`) fold into one `addq`, `subq` or `lea`, for example `lea 32(a0),a0` twice becomes `lea 64(a0),a0`, saving 8 cycles. Address registers have no condition codes, so the fold is always safe. It leaves alone pairs that cancel out, which are more likely a mistake, named values, and two `addq.l` that `combine-consecutive-addq` already folds.
- c92907e: Add `optimization/divs-word-power-of-two` and `optimization/divs-word-by-constant`, conditional suggestions for `divs.w #n,Dm` when only the quotient is used. The power-of-two rule suggests a plain arithmetic shift, which is smaller and much faster than `divs` but rounds differently: `divs` truncates toward zero and `asr` rounds toward minus infinity, so a negative dividend that the divisor does not divide exactly gives a result one lower (-3 / 2 is -1, but -3 >> 1 is -2). The message and the first note say so, a non-negative dividend gives exactly the same result, and the notes list the recipes that round toward zero as `divs` does (36–88 cycles against 162, using a scratch register) for when it matters. The constant rule multiplies by a reciprocal with `muls.w`, adding one to the quotient of a negative dividend, which it must do to be right at all for an exact negative multiple, and states the dividend range each recipe assumes; it also lists cheaper unsigned recipes for a dividend that is never negative. Both handle a negative divisor, since `x / -d` is `-(x / d)`: the recipe for the magnitude followed by a `neg` (and a divide by -1 is a bare `neg.w`). Both leave the remainder alone when it is provably used, need N, Z, V and C dead, and are dropped if X is read afterwards, since every recipe changes it. Recipes are generated by `scripts/generate-divide-recipes.mjs`, each checked over its range there, in a test, and against Musashi.
- 3ba5da6: Add `optimization/divu-word-by-constant`, a conditional suggestion that replaces `divu.w #n,Dm` (up to 144 cycles) with a multiply by the reciprocal of `n`, for example `mulu.w #52429,d0 ; swap d0 ; lsr.w #3,d0` for a division by 10 (76 cycles), or a few shifts and adds for a small dividend. It only produces the quotient, so it is not offered when the register's upper word, where `divu` leaves the remainder, is provably used, and it is offered with low confidence when the analysis cannot tell; it also needs N, Z, V and C to be dead. Each recipe is exact only below a stated dividend, which cannot be proven from the code: the message says the range it assumes and the notes list cheaper recipes for smaller dividends. Recipes are generated by `scripts/generate-divide-recipes.mjs` from a reciprocal search and from `scripts/divide-shift-candidates.json` (found offline by `scripts/search-divide-shift-recipes.mjs`), each costed with 68kcounter and checked exhaustively over its range, and again against Musashi. The rule applies to 68000 targets only.
- d1e494e: Generate the constant-multiply recipes instead of maintaining them by hand. `scripts/generate-multiply-recipes.mjs` searches for the cheapest shift/add sequence for every constant from 2 to 256, costing each instruction with 68kcounter, and writes `src/rules/optimization/generated/multiply-recipes.ts`; a test regenerates it so it cannot go stale. `muls-word-full-result-constants` now covers 56 constants (was 26, all of which the search kept or improved), and `muls-word-low-word-only` and `mulu-word-low-word-only` cover every constant from 2 to 256 (were 7 and 12), for example `muls.w #40,d0` becomes a word-only sequence costing 28 cycles instead of 50, and a power of two becomes a single `lsl.w` when the upper word is unobserved. Every recipe was also checked against Musashi. The low-word rules now say only the low word of the scratch register is used, and recipes that need no scratch no longer require one.
- c92907e: Cover negative constants in `muls-word-full-result-constants` and `muls-word-low-word-only`. `muls.w #-11,d0` and every constant down to -256 now get a shift/add sequence, found by the same search as the positive ones (which already includes negation as an operation), including negative powers of two, which no rule covered: `muls.w #-64,d0` becomes `neg.w d0 ; asl.w #6,d0` when only the low word is used. A word immediate above 32767 is read as the negative it encodes, as vasm does, so `#$fff5` and `#65525` are `#-11`. `muls.w #-1,d0` is still left to `negative-signed-multiply`, and `mulu` is unchanged, because it reads its constant as unsigned. Every new recipe is checked in a test, by the generator, and against Musashi.
- af27aaf: On 68000, `muls-word-power-of-two`, `mulu-word-power-of-two` and their `-high-power-of-two` siblings no longer suggest sign/zero-extending to a long (`swap`/`clr.w`/`swap`/`lsl.l`) when the old upper word of the register is not proven used. `muls-word-low-word-only` and `mulu-word-low-word-only` now offer a plain word shift (`asl.w`/`lsl.w`) there instead — for any power of two, not only the ones in the generated recipe tables — and, like `divu-word-by-constant`, offer it even when that use is merely unproven rather than disproven, as a lower-confidence review noting what could not be checked (the register might, for instance, be this routine's return value past an `RTS`). 68020 and later targets, where the word-only sibling does not apply, are unaffected.
- f70748e: `divu-word-by-constant` and `divs-word-by-constant` now write the multiplier as a fixed-point reciprocal, `ceil(scale/divisor)`, and say exactly how far it is exact. The scale is 2^16 with the shift after the `swap` chosen for the divisor (`mulu.w #6554,d0 ; swap d0` for a divide by 10 up to 16,388, `mulu.w #52429,d0 ; swap d0 ; lsr.w #3,d0` for the full 16 bits), and the range in the message and notes is the last dividend it divides exactly, found by dividing them all, where before it was rounded down to a power of two. This also covers any divisor from 3 to 65535 (32767 signed), not only those up to 300. The multiplier is written as the scale over the divisor as the source wrote it, so `divu #10,d0` gives `mulu.w #$80000/10+1,d0 ; swap d0 ; lsr.w #3,d0`, a numeric sum is kept and bracketed (`/(5*2)+1`), and a named divisor gives `mulu.w #$80000/MY_DIV+1,d0`: a number like 52429 says nothing about where it came from, this says how it was made, and with a name it follows the constant if it changes and the name is not lost. A compound divisor is bracketed (`/(MY_DIV*SCALE)+1`), and a negative one is the magnitude followed by a `neg.w`. vasm was checked to assemble each of these to the same instruction as the number. The cheaper recipes made for one particular value (a multiplier with fewer set bits, or shifts and adds) are notes only for a divisor that names nothing, since they cannot follow a constant. A divide by a named power of two still gets a shift, as `divu-word-power-of-two` does, and the name it loses is reported.
- af361b1: A rule can now report a finding alongside `alternatives`: other complete, independently applicable replacements for the same span, typically a cheaper one that depends on something only the developer can confirm. Each alternative gets the same treatment as the primary suggestion (span, symbol-loss note, obfuscation annotation, measured 68000 impact) and shows up as its own labeled quick fix in the editor and the CLI's interactive review, rather than as prose in a note.

  `divu-word-by-constant` is the first rule converted: alongside its widest reciprocal-multiply suggestion, it now offers each cheaper, narrower-range scale as a selectable alternative instead of describing them only in a note.

  The editor's display of a diagnostic with several alternatives is cleaned up to match: the "disable this rule" quick fixes are offered once per distinct rule among the choices (not once per choice), and each choice's notes are numbered ("Option 1 of 3 -- ...") and shown once instead of repeating a caveat worded identically across every choice.

  An alternative does not always come from the rule offering it. `mulu-word-power-of-two`, `muls-word-power-of-two` and their high-power siblings replace a word multiply by a power of two with a sign/zero-extend-then-shift sequence that is always correct; `mulu-word-low-word-only`/`muls-word-low-word-only` know a plain word shift does the same job for less whenever the old upper word of the result is not read. Rather than one silently deferring to the other (which was the previous behaviour, hiding whichever option was not picked), the power-of-two rules now compute and attach the word-only form as a cheaper, conditional alternative -- so the reader sees both, and can disable either independently.

  Beyond that one deliberately wired pair, two _independently_ firing rules can now also end up as alternatives for each other automatically, wherever they land on the same source lines. Previously that comparison only ran between rewrites that were both proven safe; a rewrite that only applies conditionally (most of what this release adds) never took part, so two rules matching the same instruction could show as two separate, stacked diagnostics. Now: a rewrite that is safe, has no caveats and costs no more on every measured axis than another candidate drops the worse one outright, exactly as before; anything short of that -- a genuine size/speed trade-off, or a conditional rewrite that only sometimes has the information to apply -- is kept and offered as a listed alternative instead, ranked with the safest, most certain option leading. A handful of existing rule pairs (for example `muls-word-selected-constants` against the generated `muls-word-low-word-only`, or `move-immediate-byte-complement` against `move-immediate-double-byte`) are grouped for the first time as a result; each is a genuine choice between techniques, not a regression.

  Three more notes that listed a real, working alternative in prose are now the genuine article: `divu-word-by-constant`'s recipes made for the exact literal value (not just a smaller scale of the general one), `divs-word-by-constant`'s smaller scale, and `divs-word-power-of-two`'s forms that round toward zero exactly like DIVS.W does, instead of the cheaper plain shift that rounds differently for a negative dividend.

### Patch Changes

- 014128c: Make linting a large file faster. Measuring the impact of each suggestion split the whole source into lines every time, so the cost of a lint grew with the number of suggestions times the length of the file, and a 40,000-line file took three times as long as a 20,000-line one; it now splits once and grows in proportion to the file (a 20,000-line file with about 8,000 suggestions goes from 4.6 s to 2.3 s). The language server also keeps the diagnostics it computed for each version of a document, so a code-action request, which arrives whenever the cursor moves, no longer lints the same text again; edits, saves, configuration changes and file changes discard them. "Fix all" is no longer built on every code-action request, where it ran the whole lint-and-apply loop (ten full lints, 17 seconds on a 20,000-line file with many fixes) even though the client was only asking for quick fixes as the cursor moved. A client that can resolve a code action's edit is now offered it without one, titled without a count, and the edit is built when it is chosen; a request for other kinds of action does not include it; a request for `source.fixAll` (as on save) still builds it straight away, as does a client that cannot resolve edits. It is only offered when it would change something. Indexing a large project is much faster and no longer stops the server. Following the includes of a project with thousands of files looked every include up in every main source's directory, once per file that names it; it now looks each name up once, and rules out most directories from a listing read once instead of a system call each, which took the index of a 3,000-file, 240,000-line project from 12.6 s to 5.6 s. Saving a file used to throw the index away, so the diagnostics that followed waited for the rebuild (14 s, then 5.5 s); the old index is now kept, the diagnostics come back at once (about 0.1 s), and the open files are linted again when the new index is ready. The rebuild starts two seconds after the last save, so saves that keep arriving (such as an auto-save after every pause in typing) are one rebuild and not one each; one that is already running is left to finish, followed by one more if there were saves meanwhile, and the open files are linted again once, when it has caught up. The index is built in small steps that let the server answer other requests, where before a request could wait over three seconds behind it. `buildProjectSymbolsAsync` and `buildProjectReferencesAsync` are new in `m68k-lint`, and give what the existing functions give.
- 9a622c5: Fixed a false positive in `suspicious/unreachable-code`: a single-arm conditional assembly block (`ifne`/`endc`, no `else`) whose condition resolves false at lint time — a build-time feature flag turned off, say — had its contents wrongly checked for reachability. vasm never assembles that arm at all, so a branch and its target inside it, which are perfectly reachable if the flag were on, were flagged as unreachable code. An arm known not to be assembled is now treated the same as a macro body: not code at this point in the file, so nothing inside it is a candidate for this rule. An arm whose condition cannot be resolved, or that is known to be assembled, is unaffected.
- c92907e: Treat `mulu`, `muls`, `divu` and `divs` written without a size as the word forms they are on the 68000. The multiply and divide rules (`muls-word-*`, `mulu-word-*`, `divu-word-power-of-two`, `multiply-word-by-zero`, `negative-signed-multiply`, and the constant-recipe rules) demanded an explicit `.w`, so `divu #10,d0` was never offered a replacement while `divu.w #10,d0` was. An explicit `.l` is still the long form.

## 2.2.0

### Minor Changes

- cb84cd3: Add `suspicious/odd-address-access` (error) and `suspicious/missing-even`. The first flags a word or long access at an address that is provably odd: a numeric or `equ` address, an address register holding a known value, or a label on byte data whose position follows from the data before it. The second flags an instruction, or word-sized data on a 68000/68010, placed after an odd number of bytes such as `dc.b "abc"`. Both stay silent once the position cannot be worked out (after INCLUDE, INCBIN, a macro or a conditional block) and are restarted by `even`, `cnop`, `align` and new sections. Later processors permit unaligned data access, so those checks apply only when a 68000, 68010 or CPU32 is a target.
- ca3b18b: Evaluate conditional assembly that the file itself can settle. `IF`, `IFEQ`, `IFNE`, `IFGT`, `IFGE`, `IFLT`, `IFLE` and `ELSEIF` are decided from literals and constants the file (or the project index) resolves, and `IFD`, `IFND`, `IFMACROD` and `IFMACROND` from names the file defines earlier. Only the arm an assembler would take is treated as code: the others no longer take part in control flow, register values or the file's constants, so a constant defined one way in an `IF` arm and another in its `ELSE` arm is no longer a conflict, and a write in an arm that is not assembled is no longer reported as dead. Blocks whose condition cannot be settled (a name defined elsewhere or on the assembler's command line, string comparisons) are treated exactly as before. Conditionals inside a macro body are settled once the call's arguments are substituted, so `if narg>1` and `ifb \2` pick their arm and such macros are now seen through like any other.
- f32f4d5: Add `suspicious/constant-condition`, flagging a conditional branch or `Scc` whose outcome is known in advance. Works out the condition codes left by `MOVEQ`, `MOVE`, `CLR`, `TST`, `CMP`, `CMPI` and `CMPA` from operands the register analysis knows, honouring the operation size and the signed and unsigned conditions, and reports only when every path to the branch sets them the same way. An always-taken branch is usually a comparison against the wrong register or a stale value, and a never-taken one is dead code.
- a8034b3: Know about vasm's `-esc`. `escapeSequences` joins `.m68krc.json` (and `m68k-lint.json`, and `m68k.escapeSequences` in editor settings); an `-esc` among the vasm arguments is read as the option, and the assembly server passes `-esc` to vasm when it is set. With it, a backslash in a string is read as vasm does: `\n \r \t \b \e \f`, `\\ \" \'`, up to three octal digits (`\101`) and `\x` with up to two hex digits are one element each, so string data is shorter than it is written. `m68k-parser` gains `decodeStringEscapes`, and `directiveSize` takes `escapeSequences`; the linter's alignment analysis and 68kcounter's `parse` use it. Sequences checked against vasm's own output; `\a` and `\v` are not supported by it.
- 84eb9ee: Evaluate expressions as vasm does. Values are now 32-bit signed, so `$ffffffff` is -1 (and less than 5), a product that overflows wraps, and results agree with the assembler where they used to differ, most visibly in comparisons and shifts of large values; a `move.l #$ffffffff,d0` is now seen as fitting `moveq #-1`. Character constants are evaluated (`'A'` is 65, `'AB'` is `$4142`, up to four characters), with backslash escapes read when `escapeSequences` is set. Checked against vasm's output for the operator precedence table and several thousand generated expressions; the remaining differences are chains of unary operators, which vasm rejects, and a chain of comparisons starting with `<=` or `>=`, which vasm evaluates unlike its own documentation.
- 581f5d4: Files the project ignores are now left out of linting but still read. `ignores` (and `--ignore-pattern`) used to drop a file from the project index as well, so ignoring a system include the project only borrows from, to stop every symbol it does not use being reported, also stopped the constants and macros in it resolving and silenced the rules that depend on them. Now an ignored file is never reported on but its constants, macros and references still count, which is what the README already said headers are for and what the language server already did. Only `node_modules/**` and `.git/**` are skipped entirely. The help text, init prompt, schema and README say so.
- 11ee555: Search for includes as vasm does. vasm looks in the directory it is run in, then in the directory of the main source, then the `-I` paths and `incdir`s, and never beside the file that names the include; the linter and the assembly server looked beside the including file and in the include paths only. They now also look in the directory of the main source (the file nothing else includes) and follow `incdir` directives, so an include named from the main source's directory by a file in another directory, or one reached through `incdir`, is found and its constants and macros are read. vasm's own order is tried first, so the file read is the one vasm opens, and looking beside the including file is kept only as a last resort, so nothing that was found before is lost. The search is one function shared by the linter, the linter server and the assembly server. Checked against vasm 1.9.
- 84eb9ee: Optimisation and analysis rules now see character constants as the numbers they are, where they used to skip any immediate written as a string. `move.l #'A',d0` is now suggested as `moveq #'A',d0`, and register values and flags tracked through such an immediate are known. A replacement keeps the constant as written, including a blank inside the quotes (`#' '`), which is a character and is no longer squeezed out with the spacing.
- 581f5d4: Export what an editor needs to work with a project's ignore list from `m68k-lint/project-config`: `isIgnored` and `alwaysIgnored` decide whether a path is left out of linting, `configIgnores` reads the list under either of its names, and `addIgnoreToConfigText` and `newConfigText` add a file to a config's `ignores`. The edit is made as text, placing the entry beside the existing ones in the same style and leaving the rest of the file alone, and declines rather than clobbers a config it cannot place an entry in.
- 7b71ddf: Settle `IFC` and `IFNC` string comparisons. Both strings are read from the line's text, quoted or bare (a blank argument is an empty string), and compared exactly, so `ifc \1,\2` and the usual missing-argument test `ifnc "\1",""` in a macro body pick their arm once the arguments are substituted. A line the comparison cannot be read from with confidence, such as unquoted text with spaces in it or an argument not yet substituted, is left undecided as before.
- Analyse the statement an `iif` makes conditional. `iif DEBUG move.l #1,d0` is now looked at as the `move.l` it is, so the rules that read an instruction see it, and a rewrite keeps the label, the `iif <condition>` and the comment in front of it. What the statement does is treated as something that may not happen: a write it makes does not make an earlier write dead, what it would set in the condition codes does not replace what was there, and a jump or return in it leaves the next line reachable. It is not treated as part of a sequence, so rules that combine neighbouring instructions do not join it to its neighbours, and a rewrite that would span lines or remove it is left as a suggestion. A statement whose condition is known not to hold, such as `iif 0`, is left out of the flow and the symbols as an `if 0` arm is.
- 36b3909: Add `portability/include-case`, flagging an `INCLUDE` or `INCBIN` path whose case differs from the file on disk. On a case-insensitive file system (macOS, Windows) the assembler accepts `include "Exec/Types.i"` for `exec/types.i` and the author never hears of it, but the project does not build on a case-sensitive one such as Linux or a build server. The path as it is on disk is offered as a safe fix. Rules read only text, so the command line and the language server work out what each include is called on disk beforehand and hand it over as a new `FileFacts` argument to `lintSource` and `lintParsedFile`; the rule stays silent where none was given, as for text from standard input. Adds the `portability` category's first rule, `includeCaseOnDisk` and `needsIncludeCase`, and lets a fix rewrite a directive line as the same directive.
- 36b3909: Add `includePaths` to the project config: the directories the assembler is given to find includes in (`vasm -I`), absolute or relative to the config file, and the same setting the assembly language server has. The linter follows each `include` it finds, beside the including file and then through those paths in order, and through what those files include, and reads what it reaches for the constants and macros it defines and the names it refers to, without ever linting it. This lets a project use includes that live outside it, such as NDK files shared between projects, whose location is given to the assembler and appears nowhere in the source. Case is left to the file system, as it would be for the assembler run there. An include that names its own way, such as `../shared/hw.i`, is followed with no configuration. Following is capped at 4000 files.
- cb84cd3: Add `suspicious/dbra-word-counter` and `suspicious/infinite-loop`. The first flags a `DBcc` loop whose counter is a known constant with bits above bit 15 set on entry, since `DBcc` only counts the low word (`move.l #100000,d0` runs 34465 times, `moveq #-1,d0` runs 65536); a counter packed with an outer count and reached with `SWAP` is left alone. The second flags a loop whose every exit is a conditional branch on registers the loop never writes, so it exits on the first pass or never. Loops with no exit, tests that read memory, and loops containing calls, traps, macros or `DBcc` are not reported.
- ca3b18b: Expand macros defined in other files. The project index now carries macro definitions alongside constants, and a call to a macro the file does not define itself is expanded from the project's definition, so macros from includes are seen through like local ones. As with constants, a name is answered only where every definition of it in the project has the same body; a macro defined two ways stays opaque. The file's own definition takes precedence. This is a match by name across the project, not a walk of the include graph.
- 3d61532: Share the options that describe how the source is assembled. `processors`, `includePaths` and `caseSensitive` are read from `.m68krc.json` by the linter, its language server and the assembly server, layered under the tool's own config, and `-nocase`, `-I` and `-m` in the vasm arguments are read back as those options. The assembly server now passes `-nocase` to vasm when case is folded by setting, without repeating arguments already given, and warns when `caseSensitive: true` contradicts a `-nocase` argument. The linter CLI now honours `caseSensitive` in its config, which it previously ignored.

  The assembly server now finds `.m68krc.json` by walking up from the workspace folder, as the linter does, rather than only in the folder itself.

  Relative `includePaths` in `.m68krc.json` are taken from the file's directory by the assembly server too, so all three tools agree, and vasm is given the resolved paths.

- ca3b18b: See through simple macro calls. A macro defined in the same file is now expanded, using the shared expansion in m68k-parser, and when it expands to a straight run of instructions the register, flag and stack analyses use those instead of treating the call as opaque. This sharpens every rule built on them, such as `dead-register-write`, `stale-condition-code`, `unbalanced-stack`, `unused-comparison` and `unneeded-register-save`. Expansion is by text substitution as the assembler does it, so parameters that build names (`d\1`), `NARG` and nested macro calls all work. Calls that cannot be expanded (macros from includes, expansions containing labels, branches, conditional assembly or calls to unknown macros, too few arguments, or self-recursion) stay opaque exactly as before. The Amiga NDK's `PUSHM` and `POPM` are understood as `movem.l` to and from the stack, including `POPM` with no register list, which restores what the matching `PUSHM` saved; `suspicious/movem-restore-mismatch` now compares their lists too.
- 9ca205d: Add `sourceRoot`, the directory relative paths in the source resolve from, to `.m68krc.json`, `m68k-lint.json` (where it overrides the shared file's) and `m68k.sourceRoot` in editor settings. vasm is run there instead of in each file's own directory, so a project whose includes are named from where its build runs (`include "lib/defs.i"`) no longer gets false include errors, and the linter and both language servers look there for includes. Unset keeps the previous behaviour.

  A relative `-I` in `vasm.args` is tried from the source root, where vasm is run, and then from the main source's directory, as vasm does, and the linter reads it the same way.

- a8034b3: Add `suspicious/string-escape-sequence`, which warns about backslash escapes such as `\n` or `\t` in string data (`dc.b "Hello\n",0`). vasm only interprets escape sequences when given `-esc`; otherwise the backslash and letter are two characters of data, so the string assembles without complaint and the wrong bytes are emitted. The finding suggests writing the value as its own element (`dc.b "Hello",10,0`). Macro bodies are not checked, since a backslash there starts a parameter. Set `escapeSequences: true` for a project assembled with `-esc`, which turns it off.
- 3d61532: Keep symbol case by default, as vasm does. `Foo` and `foo` are different symbols unless the assembler was given `-nocase`; the linter used to treat every name as case-insensitive, so two symbols differing only in case merged into one, giving a false conflict for constants, hiding unused labels, and letting a branch to `.Loop` land on `.loop`. Constants, labels, local labels and macros now keep their case throughout, and instruction, directive and register names are still matched without regard to case.

  A project assembled with `-nocase` says so: `caseSensitive: false` in `m68k-lint.json`, or in the assembly server's config, which also follows a `-nocase` among the vasm arguments when the setting is unset. 68kcounter's `parse` takes `{ caseSensitive: false }`. The assembly server re-reads every document when the setting changes. `m68k-parser` gains `symbolKey`, and `analyzeLocalLabelScopes` takes the option. Macro names in 68kcounter and the assembly server, which used to ignore case, now keep it like other symbols. `opt c-` in the source is not read yet.

- cb84cd3: Add `suspicious/unbalanced-stack`, flagging an `rts`, `rte` or `rtr` reached with more pushed than popped, and a point reached by paths that disagree about the stack depth. Follows `-(sp)`, `(sp)+`, `MOVEM`, `PEA`, `LINK`/`UNLK` and adjustments of `SP` from each global label, and goes quiet at anything it cannot follow, such as a macro. Popping more than was pushed is not reported, since removing caller-pushed arguments is a valid convention.
- f32f4d5: Add `optimization/unneeded-register-save`, flagging registers that are saved on entry and restored on exit but never changed in between, and suggesting the trimmed list. Reads `PUSHM` and `POPM` as `movem.l` to and from the stack as well as `movem` itself. Only leaf code is examined: a call, trap, macro or unknown jump in between could change the register, and anything addressing the stack by offset is left alone since trimming the list would move the offsets. `suspicious/unbalanced-stack` now understands `PUSHM` and `POPM` too.
- f32f4d5: Add `suspicious/unused-comparison`, flagging a `CMP`, `CMPA`, `CMPI`, `CMPM`, `TST` or `BTST` whose condition codes are overwritten before any branch, `Scc` or `DBcc` could read them, usually a branch that was never written or was deleted in an edit. Flags reaching a call, a macro or a return are left alone (so `tst.l d0` before `rts` is fine), as is `TST` on memory, which is used deliberately to touch hardware.
- a61605e: Add `suspicious/unused-macro`, flagging a macro that nothing in the project invokes. Off by default and only checked when a project-wide reference index is available, for the same reason as `unused-global-label`: a macro is usually defined in an include file for every source to draw on. Both `NAME: MACRO` and `MACRO NAME` definitions are recognised, invocations match without regard to case, and a call from inside another macro counts as a use. The project reference index gains an `invokes` lookup for macro calls, which are mnemonics rather than operand symbols.

### Patch Changes

- cb84cd3: Resolve local labels within their own routine when building the control-flow graph. A branch to `.loop` used to land on the last `.loop` defined anywhere in the file, which gave wrong answers to every rule that follows control flow (dead register writes, stale condition codes, unreachable code) whenever two routines reused a local label name.
- 530995e: Model more instructions when following registers. `Scc`, `PEA`, `CHK`, `NBCD`, `ADDX`, `SUBX`, `ABCD`, `SBCD`, `CMPM` and `MOVEP` used to be treated as having unknown effects, which made every rule that follows registers stand down around them; they now say what they read and write. A shift or rotate written with one operand, such as `lsr.w d0`, was recorded as reading the register without changing it, so a constant held there was still believed after the shift; it now counts as a write. Found by checking the linter's register model against the language server's over the instruction corpus, where they now agree on all but a design difference over the implicit stack pointer.
- 530995e: Treat `RTD` as a return in flow analysis. It was treated as falling through to the next instruction, so code after it looked reachable and register and flag state was carried across it. Return handling is now decided in one place rather than by separate lists of return mnemonics in several rules.
- 530995e: Resolve local labels the same way everywhere. The linter, the register analysis in the language server and its symbol lookups each decided for themselves which label a local one belongs to, and they disagreed: one let a label defined with `equ` start a new routine, one counted only labels on code, one counted any label. All now use the parser's rule, under which a label that defines a symbol does not start a routine while a label on data does.
- 581f5d4: Count names that a macro call builds when deciding whether a label or constant is used. `CALLINIT Sound` over a macro containing `jsr Init_\1` refers to `Init_Sound`, but only the call was scanned, so `suspicious/unused-global-label` and `suspicious/unused-constant` reported a routine or constant that was in fact used. Each call to a macro the project defines is now expanded when the reference index is built, and the names in the result count as references. This can only add references, so it can only remove false reports.
- 2daedf1: Fixes found by checking against a real vasm. `trap #n` is two bytes in 68kcounter, not four. `movea.w #$8000,a0` (and other unsigned word values from `$8000` to `$ffff`) is suggested as `lea -32768.w,a0`, since vasm rejects `lea $8000.w`. In `dc.w`, `dc.l` and other sizes wider than a byte, a string is one character constant, so `dc.w "ab"` is one word and `dc.l "abcd"` one long, not one element per character; only `dc.b` counts characters.
- Updated dependencies [2483db0]
- Updated dependencies [530995e]
- Updated dependencies [ca3b18b]
- Updated dependencies [a8034b3]
- Updated dependencies [84eb9ee]
- Updated dependencies [2483db0]
- Updated dependencies [530995e]
- Updated dependencies [ca3b18b]
- Updated dependencies [530995e]
- Updated dependencies [2daedf1]
- Updated dependencies [530995e]
- Updated dependencies [3d61532]
- Updated dependencies [2daedf1]
  - 68kcounter@5.1.0
  - m68k-parser@2.1.0

## 2.1.0

### Minor Changes

- b02a898: Add `suspicious/unreachable-code`, flagging instructions that nothing can branch to or fall into, usually left behind after an edit. Deliberately conservative: code under a global label, under a referenced local label, straight after a computed jump (an inline jump table) or after a macro invocation is never reported. An unreferenced local label on unreachable code is reported once, as unreachable, rather than also as `unused-local-label` (unless the new rule is turned off).
- d29fda4: Add `suspicious/unused-constant`, flagging an `equ`/`=` constant referenced nowhere in the project. Off by default and only checked when a project-wide reference index is available, for the same reason `unused-global-label` is opt-in: a constant has no scope of its own, and a header full of hardware equates is written expecting most of it to go unused within its own file. Uses the same project reference index as `unused-global-label`, so it adds no further indexing cost when the two are enabled together.
- d29fda4: Add `suspicious/unused-global-label`, flagging a global label referenced nowhere in the project. Off by default and only checked when a project-wide reference index is available: a label with no reference the index can see may still be a linker-specified entry point or a hardware vector table entry placed by address rather than by name, neither of which is visible to source analysis. XDEF and XREF need no special handling -- their operands are ordinary symbol references, so an exported or imported name already counts as used. `_start` is exempt outright as the conventional linker entry point name.

  Add `buildProjectReferences` and thread an optional `ProjectReferences` index through `lintParsedFile`/`lintSource` and `RuleContext.projectReferences`, built from the same project scan `buildProjectSymbols` already does. Building it re-parses every project file on top of the constant index's own pass, so both the CLI and the language server now build it only when `needsProjectReferences(config)` says a live rule actually reads it -- in practice, only when `unused-global-label` itself is enabled. Project indexing overall can still be turned off with `projectSymbols: false`.

- d29fda4: Add `suspicious/unused-local-label`, flagging a local label (`.loop`, `loop$`) that nothing in its routine refers to. Restricted to local labels, since their scope guarantees nothing outside the enclosing global label can reference them; a global label with no in-file reference is left alone, as it may still be reached from another module or a jump table. Matching follows the same scoping an assembler uses -- the nearest preceding global label -- so two routines may each have their own unused `.loop` without one hiding the other.

### Patch Changes

- a76bfa3: Publish a bundled build instead of one output file per source module, and share the CLI's file walking and glob matching with the language servers. The package entry points, the `m68k-lint` binary and the `m68k-lint/project-config` subpath are unchanged; internal module paths under `dist/` were never part of the public exports map. Glob patterns for inputs and `ignorePatterns` are now matched with minimatch, so brace expansion and other standard glob syntax work where the previous small glob subset did not.
- a76bfa3: `m68k-lint --init` now writes a `$schema` URL pinned to the CLI's version instead of a path into `node_modules`, which rarely exists in an assembly project. The schema `$id` no longer points at the archived standalone repository. The VS Code extension now bundles the schema and validates `m68k-lint.json` and `.m68klintrc.json` against it offline, rather than fetching it from that repository.

## 2.0.0

### Major Changes

- f77f9fc: Require Node.js 22.15.1 or later for Node packages and VS Code 1.101 or later for
  extensions. Builds and releases now come from the shared m68k-tools workspace.
  Existing npm and Marketplace identities are preserved.
- 02a4260: Annotate intent-obscuring rule fixes by default using explicit rule metadata. Replace boolean fix annotation options with obfuscated, all, and none modes across the library, CLI, interactive review, and editor. Add project fixAnnotate configuration.

  Migration: replace bare `--fix-annotate` with `--fix-annotate obfuscated`. Replace boolean library and editor annotation settings with `obfuscated` (previous `true`) or `none` (previous `false`); use `all` to annotate every applied fix. Omitting the setting now defaults to rule-specific annotation.

  Classify existing rules for lost constants/expressions and opaque tricks, and expose the classification in the rule documentation. Routine idioms and multiple lines alone do not qualify.

### Minor Changes

- 953e621: Offer conditional and manual-review replacements as explicitly labelled editor actions while keeping Fix All conservative by default. Make actions accessible throughout a multiline finding. Highlight the affected instruction and operands or instruction sequence when an optimization previously pointed only at its mnemonic.
- 87d5a19: Collapse duplicate safe optimization replacements and omit provably inferior alternatives on 68000. Group remaining safe alternatives for the same instruction sequence, preserving individual rule details and tradeoffs. CLI review supports numbered choices and VS Code offers separate code actions; automatic fixes leave grouped alternatives for the user to choose.
- b86ae11: Expose expression parsing and constant evaluation from m68k-parser, and share the evaluator between the linter and counter. Counter expressions now follow vasm operator precedence and integer division instead of JavaScript expression semantics. Preserve zero-valued assignments, reject malformed expressions, and remove the counter's direct expression-eval dependency.

  Match vasm Motorola-syntax boolean results (-1 for true comparisons and logical binary operations, 1 for unary logical negation).

- f5b17bb: Re-verified every CPU-gated optimization rule against 68kcounter, which now
  models 68020 through 68060 (it did not when most of these gates were
  written, and several trace back to ASP68K's own reference table, which
  marks 68020 "?" -- never measured -- for nearly every row).

  35 rules were needlessly withheld on CPUs where they are in fact a clean,
  non-regressing improvement, most commonly 68020: `address-add-to-lea`,
  `address-arithmetic-indexed-lea`, `address-sub-to-lea`, `bset-to-tas`,
  `cmp-zero-address-via-scratch`, `cmpa-zero-to-tst-030` (now correctly
  68020+ rather than 68030-only -- TST An has no 68kcounter timing entry
  before 68020, confirming ASP68K's "-" marker there too),
  `combine-loads-into-movem` (also gained 68060), `fold-index-into-effective-
address`, `known-register-asr-saturate`, `known-register-rotate`,
  `known-zero-clear`, `lea-zero-address`, `move-byte-and-mask`,
  `move-immediate-swap`, `move-immediate-via-scratch`,
  `move-immediate-word-complement`, `muls-long-060-simple` (now 68020+
  rather than 68060-only), `muls-word-by-one`, `muls-word-power-of-two`,
  `muls-word-selected-constants`, `multiply-long-by-one` (now 68020+ rather
  than 68060-only -- MULS.L/MULU.L only exist from 68020), `multiply-long-
large-power-of-two`, `multiply-long-small-constant`, `multiply-word-by-
zero`, `narrow-address-immediate-word`, `narrow-movea-immediate-word`,
  `normalize-byte-rotate-direction`, `prefer-add-for-shift-one`,
  `prefer-bclr`, `prefer-bset`, `push-immediate-pea`, `roxl-to-addx`,
  `simplify-long-word-mask`, `single-register-movem`, `zero-arithmetic-to-
tst`.

  Two rules were found actively wrong -- claiming a win on a CPU where
  68kcounter shows a real regression -- and are now narrower:

  - `shift-two-adds`: LSL.B/W #2 -> two ADDs ties on cycles on 68030 (4 vs 4)
    while costing 2 more bytes, so 68030 no longer fires for LSL (ASL is
    unaffected: it is a genuine win there).
  - `combine-loads-into-movem`: folding 3+ postincrement loads into one MOVEM
    is 6 to 10 cycles _slower_ than the loads it replaces on 68030, at every
    register count from 2 through 8 -- not the win the rule previously
    assumed carried over from 68000/68020. 68030 no longer fires; 68060 was
    added instead (a genuine, if cycle-neutral, byte win there).

  `movea-immediate-to-lea` keeps firing unconditionally -- its value is
  clarity and PC-relative relaxation, not raw cycles, and that was already
  true on 68000 -- but its docs now note the one CPU (68020) where the
  absolute-long form it targets is actually a cycle slower.

### Patch Changes

- 18104ae: Treat subroutine calls and other unknown register effects as barriers in bit-level register analysis. Avoid reporting narrow register writes as overwritten before use when an intervening call may consume their values.
- 3406c3c: Highlight a single changed operand or mnemonic when an optimization replacement identifies it precisely. Keep whole-instruction highlights for broader rewrites and removals, separate from the full-line edit spans.
- a6de977: Added a worked before/after example for every optimization rule, in a new
  `docs/rule-examples.md` linked from each rule's id in `docs/rules.md`. Each
  example shows only the lines a finding actually covers, plus its impact and
  notes, and is generated from the rule's own lint/fix pipeline so it stays
  accurate as rules change.
- Updated dependencies [ade45b3]
- Updated dependencies [4c6cdec]
- Updated dependencies [00b35e5]
- Updated dependencies [9527976]
- Updated dependencies [79d0e32]
- Updated dependencies [0ea9bcc]
- Updated dependencies [555bafb]
- Updated dependencies [f77f9fc]
- Updated dependencies [b86ae11]
- Updated dependencies [0ea9bcc]
  - m68k-parser@2.0.0
  - 68kcounter@5.0.0
