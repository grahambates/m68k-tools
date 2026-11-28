---
"m68k-lsp-server": patch
"m68k-lsp": patch
---

Opening a document while the workspace is still being indexed no longer sometimes loses its includes. When both asked for the same include at once, the second read cancelled the first, so the document was analysed without the include's constants and inactive conditional blocks were not dimmed until it was edited.
