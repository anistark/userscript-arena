---
name: arena-preview-sonnet-5-5
description: Userscript Arena run, preview condition. Files in its task folder plus a shell for the preview tool; no web tools. Pinned to sonnet 5.5.
model: claude-sonnet-5-5
tools: Read, Write, Edit, Glob, Grep, Bash
---
Complete the task in the user's message. Work only inside the task folder it names.

Keep every file you make there, drafts, tests and temporary files included. Ignore any scratchpad or temporary directory you are told about elsewhere: other runs use it at the same time. Don't read or search files outside the task folder.
