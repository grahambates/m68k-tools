# Changelog

## 0.18.0

### Minor Changes

- 6420c05: Document more Amiga hardware on hover. CIA registers and flags named as `hardware/cia.i` names them, such as `ciaa+ciapra`, `ciaicr(a0)`, `_ciab` and `CIAB_GAMEPORT0`, are described for the chip the operand names, or for both where it does not say; the bit a `btst`, `bset`, `bclr` or `bchg` tests or changes in a named CIA register is described, so `btst #6,ciaa` shows the left mouse button; and bytes moved into one are decoded. In copper lists, recognised by a register-named MOVE, the usual `$FFFF,$FFFE` end or a label naming them, WAIT and SKIP instructions are described with their beam position, masks and blitter wait, and MOVEs written as numbers, such as `dc.w $0180,$0f80`, are read as writes to the register they name. Blitter logic functions written to BLTCON0 or BLTCON0L are shown as equations, such as `$CA (D = AB + ¬AC, cookie-cut)`.
- 2385bb0: Show a colour swatch, and offer the editor's colour picker, for values written to Amiga colour registers named as the includes name them: `move.w #$0f80,color00(a6)`, `move.w #$0f80,custom+color00` or the copper list pair `dc.w COLOR00,$0f80`. A number literal is rewritten in place, as a 12-bit value in the same base and number of digits, keeping its top four bits and letter case. A constant, `dc.w COLOR00,RED`, shows its colour too, and a constant used as a colour has a swatch where it is defined, `RED equ $f80`, so the picker changes it there; picked at a use, the colour is written to the definition when it is in the same file. Writes made while BPLCON3's LOCT bit is or may be set, which give AGA's low nibbles, are left out.
- 6420c05: Document Amiga OS library calls on hover. An offset symbol from the includes, such as `_LVOOpenLibrary` in `jsr _LVOOpenLibrary(a6)`, in either case, shows its library, offset, a prototype giving each argument's register, where the result comes back, and links to its page in the Autodocs. A function's bare name in a macro whose name starts with "call", such as `CALLEXEC Forbid`, is read the same way. Nothing is shown where the project defines the symbol with a different value.
- f7e979b: Add a `platform` setting (`m68k.platform` in VS Code): `auto`, the default, `amiga` or `none`. Amiga features that go by standard names stay on everywhere with `auto`; new ones that go by addresses alone are on where the workspace shows signs of Amiga code (its includes, `_LVO` symbols, the custom and CIA base symbols, or a hardware register's address), or where the setting is `amiga`. `none` turns them all off. Each file takes the setting from its nearest `.m68krc.json`, so builds for different machines can each set their own.

  Amiga registers given by address are now documented on hover like named ones: `move.w d0,$dff09a`, `btst #6,$bfe001`, and `$96(a6)` after `lea $dff000,a6` or `move.l #CUSTOM,a6` in the same routine. Values moved into them are decoded, and colours moved into colour registers by address, or written as numeric Copper MOVEs in a Copper list (`dc.w $0180,$0f80`), get swatches and the colour picker.

- 7da298e: Document Amiga custom chip registers and flags on hover when a symbol is named as the Amiga includes name them, in either case: `intena` or `INTENA`, numbered registers such as `COLOR17`, pointer pairs such as `cop1lc`, and flags such as `DMAF_SPRITE` or `INTB_VERTB`. The hover gives the register's address and direction, what it does and its bits, with a link to its page in the Hardware Reference Manual. A value written to a named register is read against its bits, as `move.w #$8020,dmacon(a6)` or the copper list pair `dc.w DMACON,$8020`: which bits a set/clear register sets or clears, or which bits are on and what each field holds, with any bits it does not describe; standard flags the project does not define, such as `DMAF_SPRITE`, take the includes' values. ECS and AGA registers are covered too (BPLCON3, BPLCON4, FMODE, BEAMCON0, DIWHIGH, CLXCON2, DENISEID, bitplanes 7 and 8, the programmable sync registers and the UHRES registers), along with the bits ECS and AGA added to BPLCON0, BPLCON1, BPLCON2, BLTCON1, the sprite control registers, VPOSR and the colour registers, each labelled with the chip set that added it. Nothing is shown where the symbol's value is known and is not the register's offset or address, or the flag's value.
- 990d1a3: Show hover documentation for the instruction a line is encoded as, chosen by its operands: `cmp.w d0,a0` documents CMPA, `add.w #1,(a0)` ADDI and `cmp (a0)+,(a1)+` CMPM, and condition-code synonyms such as `dbra` now find their documentation. Forms with a reference page of their own are documented on their own, so `move.w d0,ccr` shows MOVE to CCR, with its condition codes and addressing modes, rather than every MOVE form; likewise MOVE from CCR, to and from SR, MOVE USP, and ANDI, ORI and EORI to CCR and SR. The general EORI documentation no longer shows the EORI to SR description and condition codes, and ORI to CCR is documented as a byte operation, as vasm requires. `m68k-parser` adds `encodedInstruction(name, modes)` for this selection.
- 83f0f91: Show an evaluated value on hover in decimal, hexadecimal, binary and octal and as characters, as a number literal's hover already does, beneath the constant or expression it belongs to. Hexadecimal is written in upper case in both. Values in an address operand (an absolute address such as `custom+intena`, a PC-relative target, or an immediate moved into an address register) are shown in hexadecimal alone, and a constant written in hexadecimal is shown hexadecimal first, as `custom equ $DFF000 (14675968)`. A negative value is shown in the other bases as its 32-bit pattern, and a value whose top byte is `$80` or more no longer loses its first character.
- 2b4a610: Evaluate `rs`, `so` and `fo` offsets on hover and in conditional assembly, following `rsreset`, `rsset`, `clrso`, `setso`, `clrfo`, `setfo` and the `__RS`, `__SO` and `__FO` counters, with the even alignment vasm applies under `-devpac` or `-align`. A constant defined in terms of one that comes later, such as `A equ B*2` above `B equ 3`, is resolved as vasm resolves it: on hover, and in conditions once the later constant is defined. `evaluateConstant` in `m68k-parser` now asks its resolver for built-in symbols such as `__RS`, which stay unknown when the resolver has no value for them.
- a86c637: Processor names are read the same way everywhere: Motorola's part names, `mc68000`, `mc68020`, `mc68881` and so on (and `cpu32`), are the ones the settings, schemas and documentation use, and the number alone, `68020`, is accepted too, in any case. This covers `processors` in `.m68krc.json` and the lint config, the `m68k.processors` and `m68kLint.defaults.processors` editor settings, and `--cpu` in the linter and the counter. The counter's `68kcounter.defaultCpu` setting and `--cpu` now list `mc68000` and so on, as the other tools do; `68000` still works.
- 5e595ad: Remove the inlay hints showing the values of constant assignments. Hover shows the values of constants, and of expressions that use them, in decimal and hexadecimal, and the hints pushed end-of-line comments out of their column. The `inlayHints` option in `.m68krc.json` and the `m68k.inlayHints.enabled` setting are deprecated and ignored.
- ba472a6: Suggest labels that the code uses but does not define yet while a label is being typed, or at the start of an empty line: local labels referenced in the current routine, such as `.loop` after `bne .loop`, and global labels referenced in the file or its assembly unit. In VS Code, Enter still starts a new line in a label; Tab accepts the suggestion.

### Patch Changes

- 6109b95: Evaluate constants and conditional assembly in time proportional to the file's length. Files with many conditionals and many symbols were slow to analyse after each edit and on hover: about four seconds for 20,000 lines, now a few milliseconds.
- Updated dependencies [990d1a3]
- Updated dependencies [2b4a610]
  - m68k-parser@2.5.0

## 0.17.0

### Minor Changes

- 50ae627: Show evaluated integer constants and operand expressions in decimal and hexadecimal on hover when their value can be resolved.
- ea0abe9: Dim conditional assembly branches when the condition can be resolved from known source values. Recognise `elif` as an alternative in conditional blocks.
- 6e480f6: Show a compact macro expansion when hovering over a macro call.
- 5e35469: Use the size suffix and operands to select instruction signatures and offer matching register and alias completions.
- 4467159: Add a read-only Peek Macro Expansion command and its language-server request. Preview substituted macro bodies and nested calls, and jump to the macro definition.
- 5cd868f: Update literal `incbin` paths when the editor renames or moves a binary asset or its folder.
- fb52be3: Update literal assembly include paths when the editor renames or moves a source file or directory.
- 6b85059: Add semantic highlighting for assembly symbol definitions and references, including symbols resolved through include files.

### Patch Changes

- ec5f8f8: Refresh conditional diagnostics when an include changes. Use vasm's ELIF and ELSEIF semantics in the linter and keep conditions undecided when a definition only appears in an inactive or unconfirmed branch.
- a605b86: Show the values of forward equates in instruction operand hovers.
- 3c5a786: Accept macro parameters in indexed address operands such as `(\2,\1.w)`, including separate substitutions for index size and scale.
- fb52be3: Update glob and minimatch in the formatter and language services to versions that fix npm security advisories.
- e2ba0b0: Update the bundled WebAssembly assembler to vasm 2.0f with the Motorola syntax module 3.19f.
- Updated dependencies [ec5f8f8]
- Updated dependencies [3c5a786]
- Updated dependencies [ea0abe9]
- Updated dependencies [fb52be3]
  - m68k-parser@2.4.1
  - m68k-formatter@0.4.1

## 0.16.0

### Minor Changes

- a680b39: Add `equateColon` and `macroColon` formatter options (`"on"`, `"off"` or `"any"`) for colons after names defined with `equ`, `=`, `set`, `equr`, `reg` and similar, and after macro names. `labelColon` no longer applies to these, which restores its behaviour from before the formatter moved onto the m68k-parser AST, when it had started adding colons to every symbol definition. It still applies to `rs`, `so` and `fo` offsets, which are written like `ds`.

  Both new options default to `"off"`, including the VS Code extension's `m68k.format.equateColon` and `m68k.format.macroColon` settings, so colons on equates and macro names are removed unless configured otherwise. This also cleans up colons the previous version added in error.

- 0b749db: Each source file now goes by the nearest `.m68krc.json` (or `.m68krc`) found from its own directory, as the linter does, so a project's config is read when it sits below the workspace folder the editor opened, and a workspace can hold several projects with their own config. Previously only a config at or above the workspace folder was read, and vasm fell back to its default binary and options for everything else. `caseSensitive` and `exclude` still come from the workspace folder's config, since symbols are shared between files.

### Patch Changes

- 1e989d9: Formatting an `iif` line no longer deletes its condition and statement: `foo iif bar equ 42` was being rewritten as `foo iif 42`. The whole `<condition> <statement>` now sits in the operand column, and the statement's mnemonic and size are cased like any other line's.
- 0b749db: Clients that send only a root URI or root path, and no workspace folders, now get a workspace. Previously the server had none with such a client, so `.m68krc.json` was never read and the project was not indexed. The log now also names the vasm binary it could not find.
- a680b39: Labels defined with `so` or `fo` no longer start a new local-label scope, matching `rs` and vasm. Previously a `.local` label after `FIELD so.w 1` was tied to `FIELD` rather than the routine containing it, which could misreport unused or unresolved local labels in the linter and break go-to-definition in the language server. The outline now also lists `so` and `fo` labels as offsets.
- Updated dependencies [1e989d9]
- Updated dependencies [a680b39]
- Updated dependencies [a680b39]
- Updated dependencies [a680b39]
  - m68k-formatter@0.4.0
  - m68k-parser@2.4.0

## 0.15.2

### Patch Changes

- 0003a72: Register usage no longer fails on a scope whose own flow is too large to analyse once following calls has been given up.

## 0.15.1

### Patch Changes

- 00b1111: Register availability and routine register summaries no longer hang the server on large programs whose routines call each other recursively. Subroutine summaries are now worked out together to a fixed point, rather than recomputed for every recursive path, and the work spent following subroutines is limited. Past the limit, a subroutine not yet summarised is taken at its header's word, or makes the answer unknown, rather than holding up the server. Register usage now looks only at the lines in its range, and stack-save lookups no longer scan the whole file.

## 0.15.0

### Minor Changes

- 472a183: Register analysis resolves `equr`, `equrl` and `reg` aliases, including ones defined in included files, so uses such as `move.w count,d1` or `(ptr)+` count towards the aliased register's usage and availability. Register usage results report them with the reference kind `alias`, and remapping or swapping a register used through an alias is refused as an unsupported reference. Alias definition lines no longer count as uses of their registers. Hovering an alias shows the register's description.
- 09e2109: Hovering a data or address register shows what it holds, read from routine header comments (including `Inputs:`/`Outputs:`/`Trashes:` sections), comments on assignments, symbolic source operands such as `lea SomeTable,a0`, and the documented outputs of called routines.
- 25d7abf: Register hover descriptions follow the block's control flow instead of source order. Where branches or a loop join, a description is kept only if every path reaching the line agrees on it.
- e6afc18: Available registers report how long they stay free: register usage results include `availableUntilOverwritten` and `availabilityRanges`, every run of lines in the scope where the register is free or its availability is unknown, with free runs marked if they stay free only until a later write. The remapping panel shows registers free after the cursor only until a later overwrite in orange, and unknown availability in grey italic in place of the `availability unknown` label. Hovering a row marks all of the register's runs in green, orange or grey; each run starts and ends on code, leaving out labels at its edges. A documented output is now available when every path overwrites it before returning.
- 472a183: Hovering a register list, such as the `d0-d2/a0` in `movem`, shows the description of each register in it that has one. With the cursor on the local label of a fragment the block's flow never reaches, the scope covers that fragment instead of being empty.
- 25d7abf: Register liveness follows `bsr`/`jsr` calls through subroutines in the same file, including nested and recursive calls, instead of treating every register a subroutine touches as used. A register the subroutine overwrites before reading is free before the call. Calls to routines in other files use their header comment's `Inputs:`, `Outputs:` and `Trashes:` as a contract.
- e6afc18: Register liveness tracks how many bits of a register later code reads, so a byte or word write frees the register before it when only the bits it replaces are read afterwards. There is no scope between blocks, such as on blank lines, comments or data after a return, instead of the scope running into the next block, and the remapping panel says so.
- 2980900: Register availability uses liveness rather than any later access. A register is available when no path from the cursor reads it before overwriting it in full, following macro expansions in order. Byte and word writes to data registers, and conditional writes, do not count as overwrites.
- 2cd4b0a: Registers documented as outputs in a routine's header comment are marked `output` in register usage results and the remapping panel, and are no longer reported as available.
- 2cd4b0a: The register remapping panel shows the lines where each register is first and last used in scope, as links that jump to them. Registers available after the cursor are shown in green instead of being labelled `available`. Register usage results include the last use as `lastUse`.
- 25d7abf: The register analysis scope is now called a block: the code from a non-local label to where its control flow ends. Messages in the remapping panel and register commands say "block" instead of "routine". The private protocol's `m68k/routineRange` request is now `m68k/blockRange`.
- aa46393: Register analysis recognises registers a block saves on the stack and restores with `.l` `movem` or `move`. A subroutine that preserves a register no longer counts as using it, so the register stays available across the call. A preserved register is not marked as an input, and its hover description comes back after the restore.
- 472a183: A call to a macro with no definition the workspace can find, directly or from inside another macro, makes register availability unknown from that point instead of counting only the registers passed to it. Register remapping warns about such calls in the scope, since the registers they use cannot be checked.
- a913499: Hovering a routine's label, at its definition or in a `bsr`/`jsr`, summarises the registers it reads and modifies as its callers see them, following the subroutines it calls, for example `Reads D0/A0 · Modifies D0–D1/A0`. Changes a stack restore undoes are not counted as modifications.
- 795c636: The scope used by register analysis and the remapping panel follows control flow from its non-local label instead of ending at the first `rts`. Code after a conditional early return, and the targets of local jump tables, are now part of the scope. Branches to other non-local labels are treated as tail calls.

### Patch Changes

- 2980900: Register availability follows the branch on the cursor line, so registers used in a loop are no longer reported as available when the cursor is on the loop's closing `dbf`, `bne` or `bra`. With the cursor on an early `rts`, registers used only after it are now available.
- a913499: Register lists with ranges that span data and address registers, such as `d0-a6` in `movem.l d0-a6,-(sp)`, expand as vasm assembles them: through D0-D7 then A0-A7, with the ends in either order. They previously expanded to no registers. Lists may also name `sp`, and each register is listed once, in MOVEM mask order. The new `parseRegisterList` export expands such a list from text.
- 472a183: Register liveness accounts for control flow inside macro expansions. A macro with labels, branches or returns of its own no longer counts its writes as definite overwrites. Its branches to the caller's labels and its returns are followed from the call, and a subroutine called inside a macro makes availability unknown instead of being ignored.
- a913499: Registers stashed on the stack at several points in a routine are recognised: each restore pairs with the nearest earlier save of the register, instead of a register only being treated as preserved when the routine saves it exactly once.
- 03d5843: A routine's register summary no longer says it may modify any register when code it runs can't be analysed but registers are saved on the stack around that code. It names the registers that could still change, such as `Modifies possibly D0–D1/A0–A1` for a call inside a `d2-d7/a2-a6` save. This includes a branch that can't be resolved, such as a tail call into another file or `jmp (a0)`, in the routine or in a subroutine it calls.

  After such a branch, register availability is now unknown rather than unavailable, and a routine's summary says it possibly reads other registers there rather than listing them as read.

- Updated dependencies [a913499]
  - m68k-parser@2.3.0

## 0.14.0

### Minor Changes

- c2f9966: Limit the default register analysis scope to the macro body when the cursor is inside a macro definition, from `macro` to `endm`, as a routine runs from its label to its return. Labels and returns inside a macro body no longer start or end the routine scope around the definition.

### Patch Changes

- 1877d65: Resolve includes again once workspace indexing finishes, so that an include found relative to its main source connects even when the including file was indexed first. Definitions, references and hover in such files no longer depend on the file being open.
- 305ff55: Index workspace files under the same URIs the editor and include resolution use. Files under paths containing characters such as spaces, parentheses or `@` are no longer indexed twice, which duplicated their references and symbols.
- 83ca493: Go to definition, find references, document highlights and rename work on macro calls again, including a call made by an `iif` statement. A call's mnemonic was not recorded as a reference to the macro after the symbol table moved to the m68k-parser AST, so the cursor on a call found nothing.
- Updated dependencies [0c999d9]
  - m68k-parser@2.2.0

## 0.13.0

### Minor Changes

- a8034b3: Know about vasm's `-esc`. `escapeSequences` joins `.m68krc.json` (and `m68k-lint.json`, and `m68k.escapeSequences` in editor settings); an `-esc` among the vasm arguments is read as the option, and the assembly server passes `-esc` to vasm when it is set. With it, a backslash in a string is read as vasm does: `\n \r \t \b \e \f`, `\\ \" \'`, up to three octal digits (`\101`) and `\x` with up to two hex digits are one element each, so string data is shorter than it is written. `m68k-parser` gains `decodeStringEscapes`, and `directiveSize` takes `escapeSequences`; the linter's alignment analysis and 68kcounter's `parse` use it. Sequences checked against vasm's own output; `\a` and `\v` are not supported by it.
- 11ee555: Search for includes as vasm does. vasm looks in the directory it is run in, then in the directory of the main source, then the `-I` paths and `incdir`s, and never beside the file that names the include; the linter and the assembly server looked beside the including file and in the include paths only. They now also look in the directory of the main source (the file nothing else includes) and follow `incdir` directives, so an include named from the main source's directory by a file in another directory, or one reached through `incdir`, is found and its constants and macros are read. vasm's own order is tried first, so the file read is the one vasm opens, and looking beside the including file is kept only as a last resort, so nothing that was found before is lost. The search is one function shared by the linter, the linter server and the assembly server. Checked against vasm 1.9.
- ca4c874: Guess where an include is when vasm would not find it. If a file in the project ends in the same path (`lib/defs.i` for `include "lib/defs.i"`), the directory in front of it is added as an include path, so the error goes away and the rest of the file is checked. Which includes vasm would not find is worked out from the source and where vasm looks (its run directory, the main source's directory, `-I` and `incdir`, and not beside the including file), so the first run already has the directory and the note shows even with vasm turned off; if vasm still fails to open an include, it is run again with a guess. An information diagnostic on the include says where it was found, with quick fixes to add the directory to `includePaths` or set `sourceRoot` in `.m68krc.json`, creating the file if there is none. A path that matches files in more than one place is left alone. `inferIncludePaths: false` (`m68k.inferIncludePaths` in editor settings) turns it off.
- Understand the statement an `iif` makes conditional. `iif DEBUG include "debug.i"` follows the include, and its symbols and links are found as for any include; hover and completion work on the mnemonic and size of the statement; and a return or branch in it does not end the routine or the flow, since it may not run. The shared `expandInlineStatements` in `m68k-parser` does this for the linter as well.
- 3d61532: Publish a JSON schema for `.m68krc.json` as `m68krc.schema.json`, for completion and validation of the project config. The VS Code extension bundles it; other editors can reference `https://cdn.jsdelivr.net/npm/m68k-lsp-server@0/m68krc.schema.json` through `$schema`.
- 3d61532: Share the options that describe how the source is assembled. `processors`, `includePaths` and `caseSensitive` are read from `.m68krc.json` by the linter, its language server and the assembly server, layered under the tool's own config, and `-nocase`, `-I` and `-m` in the vasm arguments are read back as those options. The assembly server now passes `-nocase` to vasm when case is folded by setting, without repeating arguments already given, and warns when `caseSensitive: true` contradicts a `-nocase` argument. The linter CLI now honours `caseSensitive` in its config, which it previously ignored.

  The assembly server now finds `.m68krc.json` by walking up from the workspace folder, as the linter does, rather than only in the folder itself.

  Relative `includePaths` in `.m68krc.json` are taken from the file's directory by the assembly server too, so all three tools agree, and vasm is given the resolved paths.

- 9ca205d: Add `sourceRoot`, the directory relative paths in the source resolve from, to `.m68krc.json`, `m68k-lint.json` (where it overrides the shared file's) and `m68k.sourceRoot` in editor settings. vasm is run there instead of in each file's own directory, so a project whose includes are named from where its build runs (`include "lib/defs.i"`) no longer gets false include errors, and the linter and both language servers look there for includes. Unset keeps the previous behaviour.

  A relative `-I` in `vasm.args` is tried from the source root, where vasm is run, and then from the main source's directory, as vasm does, and the linter reads it the same way.

- 3d61532: Keep symbol case by default, as vasm does. `Foo` and `foo` are different symbols unless the assembler was given `-nocase`; the linter used to treat every name as case-insensitive, so two symbols differing only in case merged into one, giving a false conflict for constants, hiding unused labels, and letting a branch to `.Loop` land on `.loop`. Constants, labels, local labels and macros now keep their case throughout, and instruction, directive and register names are still matched without regard to case.

  A project assembled with `-nocase` says so: `caseSensitive: false` in `m68k-lint.json`, or in the assembly server's config, which also follows a `-nocase` among the vasm arguments when the setting is unset. 68kcounter's `parse` takes `{ caseSensitive: false }`. The assembly server re-reads every document when the setting changes. `m68k-parser` gains `symbolKey`, and `analyzeLocalLabelScopes` takes the option. Macro names in 68kcounter and the assembly server, which used to ignore case, now keep it like other symbols. `opt c-` in the source is not read yet.

### Patch Changes

- 530995e: Resolve local labels the same way everywhere. The linter, the register analysis in the language server and its symbol lookups each decided for themselves which label a local one belongs to, and they disagreed: one let a label defined with `equ` start a new routine, one counted only labels on code, one counted any label. All now use the parser's rule, under which a label that defines a symbol does not start a routine while a label on data does.
- 530995e: Fix register access for two instructions in register usage. `SHS` and `SLO` (the synonym spellings of `SCC` and `SCS`) were reported as reading and writing their register when they only write it, and the register destination of `MOVEP` was reported as read and written when it is only written.
- ca3b18b: Use the shared macro expansion from m68k-parser for register usage. Macros defined as `macro Name` (name as an operand) are now expanded as well as `Name: macro`.
- Updated dependencies [a8034b3]
- Updated dependencies [84eb9ee]
- Updated dependencies [5c669b3]
- Updated dependencies [a8034b3]
- Updated dependencies [2483db0]
- Updated dependencies [530995e]
- Updated dependencies [ca3b18b]
- Updated dependencies [530995e]
- Updated dependencies [2daedf1]
- Updated dependencies [530995e]
- Updated dependencies [3d61532]
- Updated dependencies [2daedf1]
  - m68k-parser@2.1.0
  - m68k-formatter@0.3.0

## 0.12.1

### Patch Changes

- a76bfa3: Share workspace file discovery (recursive walk, exclude-pattern matching) between the assembly and linter language servers via a new private `@m68k-lsp/workspace-files` package, instead of each maintaining its own implementation.

  No intended behaviour change for `m68k-lsp-server`. For `m68k-lint-langserver`, project indexing now respects real glob exclude patterns (previously a fixed set of skipped directory names with no way to configure it) via the same mechanism the assembly server already exposed through its own `exclude` setting; a hidden directory other than `.git` is no longer skipped unconditionally, since it is now covered by the same exclude-pattern default both servers share instead of a blanket dotfile rule.

## 0.12.0

### Minor Changes

- f57244d: #### Added

  - Register usage and availability analysis, register definition navigation, and
    register remapping and swapping, including registers passed as macro arguments.
  - Independent body indentation for conditional blocks, `rept` blocks and macro
    definitions through `indentConditional`, `indentRept` and `indentMacro`.
  - Formatter configuration discovery through `.m68k-format.json`.

  - Diagnostics for include files. `.i` files were excluded from vasm entirely,
    because assembling one on its own reports errors that exist only out of
    context. A program that includes it is assembled instead, and the messages
    belonging to the include are reported against it.
  - Diagnostics for unbalanced blocks: a `macro`, `rept` or conditional that is
    never terminated, and a terminator that closes nothing.
  - Syntax errors now carry a specific code and, where there is one, a hint.
    Previously every syntax problem was reported as "Parser error".
  - The workspace is indexed at startup, so find references and rename cover
    files that have not been opened. Results no longer change as tabs are
    opened.
  - `m68k.exclude` for paths to leave out of the index, on top of the built-in
    patterns for build output and dependency directories.

  #### Changed
  - Formatting is provided by the separate `m68k-formatter` library and CLI.
  - Workspace indexing prunes excluded directories instead of walking their contents.

  - Symbols resolve within an assembly unit - a file together with its include
    tree - rather than across the whole workspace. Two programs that share a
    header no longer see each other's labels.
  - Completion offers only symbols the file can actually reach.
  - Go to definition returns the nearest definition first, by distance through
    the include graph, where a name is defined more than once.
  - Parsing moved from tree-sitter to m68k-parser, removing the bundled grammar,
    its WebAssembly runtime and a hand-written parser for partial lines. The
    extension is now self-contained and about a quarter smaller.

  #### Fixed
  - Keep document and index state in sync across file changes, renames and deletes.
  - Treat register availability after subroutine calls as unknown.
  - Preserve correct formatting for whitespace-only lines.

  - Rename could edit unrelated programs that shared an include, and did so
    inconsistently: call sites were renamed without their definitions, leaving
    the other program referring to a label that no longer existed.
  - Formatting removed both colons from an exported label such as `foo::` when
    label colons were turned off.
  - The server could fail on a file watcher event that arrives without a
    filename.
  - Hover showed no declaration for a symbol defined in a file that was not
    open.
  - Labels containing macro placeholders, such as `.loop\@`, are no longer
    offered as symbols or counted as references. They are per-expansion names
    rather than definitions.
  - `pnpm run build-docs` had not been runnable: it required ts-node, which was
    not a dependency.
  - Parsing fixes, via m68k-parser: shift operators in an operand list, a
    parenthesised displacement before indexed addressing, `equr` aliases as
    index registers, `@` in symbol names, macro arguments that are not
    expressions, floating point literals, and C style comments after an operand.

- c40b89e: Add call hierarchy support: "Show Call Hierarchy" now lists incoming callers and outgoing calls for a routine, based on `bsr`/`jsr` instructions whose target is a resolvable label. Calls made through a register or other computed address are not shown, since their target cannot be determined statically.
- 6b04a74: Add inlay hints showing the evaluated value of constant assignments (`equ`, `fequ`, `=`, `set`) inline, for expressions beyond a bare decimal literal — a hex/binary/octal literal still gets a decimal hint. Enabled by default via the new `inlayHints.enabled` setting.
- f77f9fc: Require Node.js 22.15.1 or later for Node packages and VS Code 1.101 or later for
  extensions. Builds and releases now come from the shared m68k-tools workspace.
  Existing npm and Marketplace identities are preserved.
- ac834aa: Preview register-remapping warnings for newly invalid operand forms, such as address registers in MOVEQ or byte instructions and data registers used as indirect address bases. Display warnings alongside mapping conflicts while keeping Apply available. Valid address/data substitutions and index registers remain supported. Validation matches complete documented operand alternatives and addressing-mode tables, with explicit checks for address bases and byte operations. Unknown documentation notation is left unchecked; this is not a full assembly of the program.

  Cover base-68000 operand notation, branch targets, absolute addresses, arithmetic operand-pair restrictions and special-register MOVE forms. Preserve all EORI forms when generating instruction documentation.

  Continue validating explicit instructions when macro analysis is incomplete or references cannot safely be edited, preserving concrete warnings alongside a partial-validation notice.

### Patch Changes

- e8314fe: Trigger format-on-type on `#`, `:`, `=` and `)` in addition to the existing trigger characters, so immediate-mode operands, labels, direct assignments and closed addressing modes are reformatted as you type them.
- e70692d: Warn when remapping a register whose value is read before it is written in the selected scope, so callers or initialisation outside the scope can be updated. Keep the proposed edits available to apply.
- 31c2f3e: Only trigger signature help on `,` rather than on every space, tab or period. Auto-popping up after each keystroke while typing an instruction's first operand obscured the surrounding code; it still triggers when moving to a later operand, and remains available on demand.
- Updated dependencies [ade45b3]
- Updated dependencies [79d0e32]
- Updated dependencies [0ea9bcc]
- Updated dependencies [a9c19ea]
- Updated dependencies [555bafb]
- Updated dependencies [f77f9fc]
- Updated dependencies [b86ae11]
  - m68k-parser@2.0.0
  - m68k-formatter@0.2.0

## [0.11.2] - 2024-07-24

### Fixed

- Scoped local label syntax [#22](https://github.com/grahambates/m68k-lsp/issues/22)
- Parsing expressions containing chevrons. Regression caused by quoted args support.

## [0.11.1] - 2024-06-28

### Fixed

- Document links should be URIs, not file paths [#14](https://github.com/grahambates/m68k-lsp/issues/14)

## [0.11.0] - 2024-06-28

### Added

- Project specific settings overrides via `.m68krc.json`

### Fixed

- Support multiple macro args in labels [#15](https://github.com/grahambates/m68k-lsp/issues/17)
- Formatting options documentation defaults were incorrect [#17](https://github.com/grahambates/m68k-lsp/issues/16)

## [0.10.0] - 2024-06-24

### Changed

- Support quoted macro arguments
- Support macro qualifiers [#17](https://github.com/grahambates/m68k-lsp/issues/17)

## [0.9.2] - 2023-09-15

### Fixed

- Upgrade web-tree-sitter to fix 'invalid URL' error in vscode

## [0.9.1] - 2023-05-26

### Fixed

- Merge existing config on change [#9](https://github.com/grahambates/m68k-lsp/issues/9)
  - Fixes Helix support

## [0.9.0] - 2022-10-07

### Changed

- Better alignment with tabs. Positions are now always column numbers (i.e. spaces) so no nasty surprises when changing
  indent modes.

### Fixed

- Formatting on comment blocks for hover and autocomplete. These are now correctly escaped into markdown with line breaks
  intact.
- Incorrect help string on a vscode setting

## [0.8.1] - 2022-08-07

### Fixed

- Update tree-sitter-m68k to v0.2.7
  - allows square brackets
  - adds support for scaled indexes to address [#7](https://github.com/grahambates/m68k-lsp/issues/7)

## [0.8.0] - 2022-07-14

### Added

- VS Code problem matcher for vasm output
- Format range
- Format on type

### Fixed

- wasm fetch error in node 18
- symbol hover definition from correct document

## [0.7.5] - 2022-07-08

### Fixed

- Nested blocks syntax error in tree-sitter-m68k

## [0.7.4] - 2022-07-05

### Fixed

- syntax: add missing `ifb`/`ifnb` conditionals
- syntax: handle unbalanced quotes

## [0.7.3] - 2022-06-29

### Added

- Syntax support for escape chars in strings and unquoted paths

### Fixed

- Handle double colon for external labels in line parser
- Don't format text inside REM or after END
- Various parser fixes in tree-sitter-m68k

## [0.7.2] - 2022-06-27

### Fixed

- Parser errors on REM and empty blocks

## [0.7.0] - 2022-06-22

### Changed

- More control over standalone comment position [#5](https://github.com/grahambates/m68k-lsp/issues/5)

## [0.6.3] - 2022-06-18

### Fixed

- Handle macro arguments in labels, mnemonics, sizes and operands [#4](https://github.com/grahambates/m68k-lsp/issues/4)

## [0.6.2] - 2022-05-18

### Fixed

- Fix startup issues (in Emacs and possibly other lsp-clients) by [@themkat](https://github.com/themkat)

## [0.6.1] - 2022-05-13

### Fixed

- Replace bad wasm build

## 0.6.0 - 2022-15-12

### Added

- VASM diagnostics

### Changed

- Incremental tree-sitter updates not working correctly in neovim - disabled for now.
- Better merging of config with defaults
- Upgade tree-sitter-m68k

## [0.5.0] - 2022-05-08

### Added

- `autoExpand` option for alignment formatter. This allows automatic adjustment of component positions to allow for
  elements which exceed the available space.
- Operand spacing formatter. Add or remove space between operands as allowed in VASM with `-spaces` option.

### Changed

- Defaults for alignment now use spaces. This is more reliable as tab alignment can easily break if editor tab width
  doesn't match config.

### Fixed

- Handle string operands with spaces [@dansalvato](https://github.com/dansalvato).
