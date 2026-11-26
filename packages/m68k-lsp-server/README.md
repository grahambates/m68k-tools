# Motorola 68000 family language server

![example workflow](https://github.com/grahambates/m68k-tools/actions/workflows/build.yml/badge.svg)
[![npm version](https://img.shields.io/npm/v/m68k-lsp-server.svg)](https://www.npmjs.com/package/m68k-lsp-server)

[Language Server Protocol](https://github.com/Microsoft/language-server-protocol) implementation for Motorola 68000
family assembly, using [m68k-parser](https://github.com/grahambates/m68k-tools/tree/main/packages/m68k-parser)

- Suitable for use with LSP supporting editors e.g. [Neovim](https://neovim.io/)
- Includes [VS Code extension](https://marketplace.visualstudio.com/items?itemName=gigabates.m68k-lsp)

## Features

- Auto-completion:
  - Instruction mnemonics
  - Assembler directives
  - Registers, with what comments and assignments say they hold
  - Symbols
  - Label definitions: labels the code uses but does not define yet
- Code Linting
  - Parser errors
  - Processor support
- Code Folding
- Document Formatting
- Document Highlights
- Colour swatches and a colour picker for values written to Amiga colour registers (`dc.w COLOR00,$0f80`, or by address, `move.w #$0f80,$180(a6)`)
- Semantic highlighting for resolved symbols and their declarations
- Values on hover for resolved constants, `rs`/`so`/`fo` offsets and operand expressions, including constants defined later in the source, in decimal, hexadecimal, binary and octal and as characters
- Dimming for conditional assembly branches that can be resolved from known source values
- Document Links
- Document Symbols
- Register usage and availability analysis, navigation, swapping and remapping;
  macro calls are expanded, including macros defined in included files
- Workspace indexing and assembly-unit-aware symbol lookup
- Find References
- Go to definition
- Call Hierarchy
- Macro expansion preview through the `m68k/macroExpansion` request
- Hover
  - Macro call expansion preview
  - Instruction/directive documentation, for the instruction the operands select
    (`cmp.w d0,a0` shows CMPA, `add.w #1,(a0)` shows ADDI, `move.w d0,ccr` shows
    MOVE to CCR)
  - Symbol info
  - Data/address register descriptions from comments and assignments
  - Amiga custom chip registers and flags named as the includes name them (`intena`, `DMAF_SPRITE`), with their bits and a link to the Hardware Reference Manual, and values written to them decoded bit by bit, including blitter minterms as logic equations
  - Amiga CIA registers and flags (`ciaa+ciapra`, `CIAB_GAMEPORT0`), the bits `btst`/`bset`/`bclr`/`bchg` test and change in them, and bytes written to them
  - Copper WAIT, SKIP and numeric MOVE instructions in copper lists (`dc.w $2c07,$fffe`)
  - Amiga OS library calls (`jsr _LVOOpenLibrary(a6)`), with the library, offset, each argument's register and a link to the Autodocs
  - Amiga registers given by address alone (`$dff096`, `btst #6,$bfe001`, or `$96(a6)` after `lea $dff000,a6`), where the workspace shows signs of being Amiga code or the `platform` setting says so
- Multiple workspaces
- Rename Symbols
- Signature Help and completions that take the size suffix and operand forms into account

Requires Node.js 22.15.1 or later. The VS Code extension requires VS Code 1.101 or later.

## Installation

Install the package via npm:

```
npm install --global m68k-lsp-server
```

## Usage

### Neovim

Configure using [nvim-lspconfig](https://github.com/neovim/nvim-lspconfig)

e.g.

```lua
require('lspconfig').m68k.setup{
  on_attach = on_attach,
  init_options = {
    includePaths = { '../include', '/home/myuser/includes' },
    format = {
      case = {
        instruction = 'upper'
      }
    }
  }
}
```

### Emacs

See [emacs-m68k](https://github.com/themkat/emacs-m68k)

### Standalone server

Start the server e.g.:

```
m68k-lsp-server --stdio
```

## Configuration

The LSP client can configured using the following settings, either as initialization options, or as a `.m68krc.json` file for project specific overrides.

Each source file goes by the nearest `.m68krc.json` (or `.m68krc`) in its own directory or a directory above it, so a workspace can hold several projects with their own config. Only the nearest file is read; files further up are not merged with it. A file with no config of its own uses the one found from the workspace folder, if any.

A few settings must agree across every file, because symbols are shared between files through includes: `caseSensitive` (and `-nocase` in `vasm.args`, as it affects symbols) and `exclude`. These are taken from the config found from the workspace folder, not from each file's own. vasm is still run with each file's own arguments.

`.m68krc.json` is also read by the linter and its language server for the options they share: `processors`, `includePaths` and `caseSensitive`. A relative include path is taken from the directory of that file. Other keys are ignored by them.

The assembler is run with the custom `vasm.args` followed by what these options imply: `-I` for each include path, `-m` for each processor and `-nocase` when `caseSensitive` is false, each only if the arguments do not already say so. A `-nocase` or `-I` among the arguments is likewise read back as the option, so the two forms agree. Setting `caseSensitive: true` alongside `-nocase` logs a warning. A relative `-I` in `vasm.args` is relative to where vasm is run, the source root (see below), and then to the main source's directory, as vasm tries it; the linter reads it the same way.

A JSON schema for the file is published as `m68krc.schema.json` in this package, and is bundled with the VS Code extension. In other editors, reference it from the file:

```json
{
  "$schema": "https://cdn.jsdelivr.net/npm/m68k-lsp-server@0/m68krc.schema.json"
}
```

### Processors:

Lists the processor(s) that your code is targeted at. This controls completion suggestions and provides diagnostics.

```json
{
  "processors": ["mc68030", "mc68881"]
}
```

Default: `["mc68000"]`

Supported values: `mc68000`, `mc68010`, `mc68020`, `mc68030`, `mc68040`, `mc68060`, `mc68881`,
`mc68851`, `cpu32`. The number alone, such as `68030`, is accepted too.

### Include Paths:

Additional paths to use to resolve include directives. This is equivalent to `INCDIR` in source. It should probably
include anything you pass to vasm `-I` arguments. Can be absolute or relative; in a `.m68krc.json`, relative paths are taken from that file's directory.

```json
{
  "includePaths": ["../include", "/home/myuser/includes"]
}
```

Default: `[]`

### Source root:

The directory that relative paths in the source, such as `include "lib/defs.i"`, resolve from. It is
where vasm is run, so it should be where your build runs it, usually the project root. Relative to the
`.m68krc.json` it is in (or the workspace folder, from editor settings). Unset, each file's own directory is
used, which is also where vasm is run. The linter and its language server look here for includes too,
after the file's own directory and before the include paths.

```json
{
  "sourceRoot": "."
}
```

Default: unset

### Updating includes when files move

When the editor supports the LSP file-rename request, the server offers edits to literal `include` and `incbin` operands in indexed workspace sources. It checks how the include resolves before and after the move, including when an assembly entry point moves and changes the search directory for nested includes. Paths that still resolve correctly are left as written. An include with conflicting targets in different assembly units is skipped.

### Inferred include paths:

The server works out which includes vasm would not find, from where vasm looks: the directory it is run in,
the directory of the main source, the `-I` paths and `incdir`s, and not beside the file that names the
include. For each it looks for project files that end in the same path. If `include "lib/defs.i"` would not
be found and the project has `<dir>/lib/defs.i`, vasm is given `<dir>` as an include path, so the include
is found and the rest of the file is checked. If vasm still cannot open an include, for one made by a macro
say, it is run again with the same kind of guess. An information diagnostic on the
include says so, with quick fixes to add the directory to `includePaths` or set it as the `sourceRoot` in
`.m68krc.json`, whichever is meant: to vasm the two are the same. A path that could be resolved more than one
way is left alone. Turn it off with `inferIncludePaths: false`.

```json
{
  "inferIncludePaths": false
}
```

Default: on

### Platform:

Which platform's hardware and OS features are on. Some go by standard names: Amiga register and flag
symbols such as `intena` and `DMAF_SPRITE`, and library offsets such as `_LVOOpenLibrary`. These are
evidence enough, and are on everywhere with the default, `auto`. Others go by addresses alone, which
could mean something else on another machine: `move.w d0,$dff180`, or `$96(a6)` after
`lea $dff000,a6`. With `auto` these are on for the platforms the workspace shows signs of; for the
Amiga, its includes (`hardware/custom.i`, `exec/exec_lib.i`), those symbols, or a number that is a
hardware register's address. `amiga` turns all the Amiga features on, and `none` turns them all off.

Each file goes by its nearest `.m68krc.json`, so a project building for several machines can set
each build's platform in its own directory. Shared code above them keeps the workspace's setting.

An address register's value is followed back through the routine to a `lea address,An` or
`move.l #address,An`; anything else that may change it on the way, including a call for A0 and A1,
leaves it unknown.

```json
{
  "platform": "amiga"
}
```

Default: `auto`

### Escape sequences:

Whether the assembler reads backslash escapes in strings (`vasm -esc`), so `dc.b "Hello\n"` holds a newline.
Without it a backslash is an ordinary character. Leave it unset and an `-esc` among the vasm `args` is
honoured instead; `-esc` is added to the arguments when this is true. The linter uses it to size string
data and to decide whether to warn about escapes that would not mean what they say.

```json
{
  "escapeSequences": true
}
```

Default: unset (off unless `-esc` is in the vasm arguments)

### Case Sensitivity:

Whether `Foo` and `foo` are different symbols (labels, constants and macros). They are, unless vasm is
given `-nocase`, so this is on by default. Leave it unset and a `-nocase` among the vasm `args` is
honoured instead; set it to override that either way. Instruction and directive names are always
matched without regard to case. Changing it re-reads every document.

```json
{
  "caseSensitive": false
}
```

Default: unset (case-sensitive unless `-nocase` is in the vasm arguments)

### vasm diagnostics:

The server can use [vasm](http://www.compilers.de/vasm.html) to provide diagnostic messages. When enabled it will assemble source files on save/open and display any errors or warnings.

The server will use a local `vasmm68k_mot` executable if one exists in your path or is configured in `vasm.binPath`, otherwise it will default to a bundled version complied in Web Assembly.

```json
{
  "vasm": {
    "provideDiagnostics": true,
    "binPath": "vasmm68k_mot",
    "args": [],
    "preferWasm": false,
    "exclude": []
  }
}
```

(defaults)

| Property             | Description                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| `provideDiagnostics` | Enable vasm diagnostics                                                                                         |
| `binPath`            | Filename or full path of vasm executable binary                                                                 |
| `args`               | Custom arguments to pass to vasm. Include paths and processor(s) from server config will automatically be added |
| `preferWasm`         | Always use bundled Web Assembly vasm                                                                            |
| `exclude`            | File patterns to ignore and not build directly e.g. `["*.i"]`                                                   |

### Formatting:

Formatting is provided by the [m68k-formatter workspace package](https://github.com/grahambates/m68k-tools/tree/main/packages/m68k-formatter#readme),
which also includes a standalone CLI. Build it with `pnpm run build:formatter`, then
run `node packages/m68k-formatter/cli.js --write 'src/**/*.s'` or use `--check` for CI.

Both the CLI and language server read the nearest `.m68k-format.json` above the
source file. This file contains the options below directly, without the `format`
wrapper. File settings override editor configuration; formatting-request options
such as tab size and spaces/tabs take precedence.

The language server supports document formatting which can be configured using the following options:

#### Case

Enforce consistency of upper/lower case on elements which are normally case insensitive.

| Option  | Behaviour          |
| ------- | ------------------ |
| `upper` | Upper case         |
| `lower` | Lower case         |
| `any`   | Do not change case |

This can either be configured globally for all elements:

```json
{
  "format": {
    "case": "lower"
  }
}
```

or per element type

```json
{
  "format": {
    "case": {
      "instruction": "lower",
      "directive": "lower",
      "control": "upper",
      "sectionType": "lower",
      "register": "lower",
      "hex": "lower"
    }
  }
}
```

| Element       | Description                                           |
| ------------- | ----------------------------------------------------- |
| `instruction` | Instruction mnemonic/size e.g. `move.w`               |
| `directive`   | Assembler directive mnemonic/qualifier e.g. `include` |
| `control`     | Assembler control keywords e.g. `ifeq`/`endc`         |
| `sectionType` | Section type e.g. `bss`                               |
| `register`    | Register name e.g. `d0`,`sr`                          |
| `hex`         | Hexadecimal number literal                            |

Default: `"lower"`

#### Label colon

Determines whether labels should have a colon suffix.

Can be set for all labels:

```json
{
  "format": {
    "labelColon": "on"
  }
}
```

or individually for global and local labels:

```json
{
  "format": {
    "labelColon": {
      "global": "on",
      "local": "off"
    }
  }
}
```

| Option       | Behaviour                                             |
| ------------ | ----------------------------------------------------- |
| `on`         | Add colon                                             |
| `off`        | Remove colon                                          |
| `notInline`  | No colon for labels on same line as instruction       |
| `onlyInline` | Only add colon for labels on same line as instruction |
| `any`        | Do not change                                         |

Default: `"on"`

This applies to labels marking a position and to structure and frame offsets
(`rs`, `so`, `fo`). Names given a value and macro names have their own options.

#### Equate colon

Determines whether names given a value with `equ`, `=`, `set`, `fequ`, `fset`,
`equr`, `equrl`, `fequr`, `fequrl`, `reg` or `freg` should have a colon suffix,
e.g. `MyConst: equ 1`.

```json
{
  "format": {
    "equateColon": "off"
  }
}
```

| Option | Behaviour     |
| ------ | ------------- |
| `on`   | Add colon     |
| `off`  | Remove colon  |
| `any`  | Do not change |

Default: `"off"`

#### Macro colon

Determines whether macro names should have a colon suffix, e.g.
`MyMacro: macro`. Takes the same options as equate colon.

```json
{
  "format": {
    "macroColon": "off"
  }
}
```

Default: `"off"`

#### Operand space

Include space between operands e.g. ` move d0, d1`. VASM needs `-spaces` or `-phxass` option to support this.

| Option | Behaviour     |
| ------ | ------------- |
| `on`   | Add space     |
| `off`  | Remove space  |
| `any`  | Do not change |

Default: `"off"`

```json
{
  "format": {
    "operandSpace": "off"
  }
}
```

#### Quotes

Quote style to use for strings and paths.

```json
{
  "format": {
    "quotes": "single"
  }
}
```

| Option   | Behaviour          |
| -------- | ------------------ |
| `single` | Single quotes: `'` |
| `double` | Double quotes: `"` |
| `any`    | Do not change      |

Default: `"double"`

#### Align

Indents elements to align by type.

```json
{
  "format": {
    "align": {
      "mnemonic": 8,
      "operands": 16,
      "comment": 48,
      "operator": 0,
      "value": 0,
      "indentStyle": "space",
      "tabSize": 8,
      "autoExtend": "line"
    }
  }
}
```

(defaults)

| Property            | Description                                                                           |
| ------------------- | ------------------------------------------------------------------------------------- |
| `mnemonic`          | Position of instruction/directive mnemonic and size e.g. `move.w`,`include`.          |
| `operands`          | Position of operands e.g. `d0,d1`.                                                    |
| `comment`           | Position of comment following statement. Comments on their own line are not affected. |
| `operator`          | Position of `=` character in constant assignment                                      |
| `value`             | Position of value in constant assignment                                              |
| `standaloneComment` | Position / behaviour of comment with no other elements on the same line.              |
| `indentStyle`       | Character to use for indent - `tab` or `space`.                                       |
| `tabSize`           | Width of tab character to calculate positions when using `tab` indent style.          |
| `autoExtend`        | Behaviour when a component exceeds the available space between positions. See below.  |

Block contents can be indented independently with `format.align.indentConditional`,
`format.align.indentRept`, and `format.align.indentMacro`. Each is an additional
width in columns, defaulting to `0` (disabled). For example:

```json
{
  "format": {
    "align": {
      "indentConditional": 4,
      "indentRept": 4,
      "indentMacro": 4
    }
  }
}
```

Nested widths add together. Opening, alternative (`else`/`elseif`), and closing
directives align at the enclosing level. Mnemonics, operands, assignments, and
aligned comments shift together; labels remain in column zero. Existing
`indentStyle` and `tabSize` settings control the whitespace used. Comments in
column zero and comments configured with `standaloneComment: "ignore"` stay put.

Options for `standaloneComment`:

| Option        | Behaviour                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `"nearest"`   | Align to nearest element position (default). E.g. if current position is closest to mnemonic it snaps to that column |
| `"ignore"`    | Don't align                                                                                                          |
| `elementName` | Align to named element position e.g. `"label"`, `"mnemonic"`, `"operands"`                                           |
| `number`      | Numeric literal position                                                                                             |

Options for `autoExtend`:

| Option  | Behaviour                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `line`  | Adjust the position for the affected line only                                                                                |
| `block` | Adjust the position, maintaining alignment for all lines within the same block i.e. code separated by two or more line breaks |
| `file`  | Adjust the position, maintaining alignment for all lines in the source file                                                   |

#### Trim whitespace

Remove trailing whitespace from lines?

```json
{
  "format": {
    "trimWhitespace": true
  }
}
```

default: `true`

#### Final new line

Require line break on final line?

```json
{
  "format": {
    "finalNewLine": true
  }
}
```

#### End-of-line character

New line type: `lf`, `cr`, `crlf`

```json
{
  "format": {
    "endOfLine": "lf"
  }
}
```

default: `lf`

## TODO

- Full documentation for 68010+ instructions
- Diagnostics
  - Instruction signatures
- Other platforms: Atari TOS calls and hardware, Mega Drive VDP commands

## License

This project is made available under the MIT License.

## Development

Open the monorepo root and follow the [workspace development instructions](https://github.com/grahambates/m68k-tools#development). Select **Assembly: Extension + server** in VS Code to debug both processes.

## Release notes and licence

See [CHANGELOG.md](CHANGELOG.md) for released changes. Pending release notes live in the root `.changeset` directory. This package is [MIT licensed](LICENSE.md).
