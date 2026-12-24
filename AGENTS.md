# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

Use the offline fixtures described in UPDATING.md. Never use a live torrent as a smoke test.
Keep the media mount separate from state and settings. A failed grant must stop the service.
Run both CPU builds serially. They share a single generated staging folder.
