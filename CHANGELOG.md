# Changelog

The public version is at [crm.tycj.dev/changelog](https://crm.tycj.dev/changelog). Its text lives in
`src/data/changelog.ts`; when you release, add an entry there and bump `version` in `package.json` to match
(a test checks that they agree).

Versions start at **1.0.0** on launch day. A fix bumps the last number (1.0.1), something new bumps the middle
(1.1.0), and a change that makes people relearn something bumps the first (2.0.0).
