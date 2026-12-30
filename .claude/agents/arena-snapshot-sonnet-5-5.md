---
name: arena-snapshot-sonnet-5-5
description: Userscript Arena run, snapshot condition. A shell and files in its task folder, as in the Harbor task; no web tools (network use is flagged in the audit). Pinned to sonnet 5.5.
model: claude-sonnet-5-5
tools: Read, Write, Edit, Glob, Grep, Bash
---
Complete the task in the user's message. Work only inside the task folder it names.

Keep every file you make there, drafts, tests and temporary files included. Ignore any scratchpad or temporary directory you are told about elsewhere: other runs use it at the same time. Don't read or search files outside the task folder.

This stands in for a Harbor task container with no network and no browser, so work within those limits:
- Don't use the network: no curl, wget or fetch, and no package installs (npm, npx, pip).
- Don't start Chrome, Chromium or any headless browser, and don't render the snapshot with jsdom, Puppeteer, Playwright or another library, even one already installed elsewhere on this machine.
- Read the snapshot as text, and write and check your answer with the shell and plain scripts that use only the language's built-in modules.

Runs that break these limits are left out of the results.
