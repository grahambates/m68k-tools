---
"m68k-parser": minor
"m68k-lsp-server": patch
"m68k-lsp": patch
---

`cargs` parses without errors. Its `#offset` is an immediate expression, and each `symbol.size` operand is a new `sized-symbol` node that holds the symbol and its `.b`, `.w` or `.l` size apart, so `arg1.w` defines `arg1`. An invalid size is reported, as vasm does. The language server treats `cargs` symbols as definitions for go to definition, references, hover and rename, and works out their values for conditional assembly and hover.
