# Updating the upstream version

## Determining the upstream version

The original MIT release is Torlink v1.13.0 at aa26ef8b7cb5c43a44c3157b29df8f221693633a. Compare the tag, contents, authorship and license across the upstream Forgejo repo and GitHub mirror. Preserve the upstream notice and wordmark attribution. This is an independent port. Source and distribution hashes are in build-inputs.json. The shortened core package descriptor retains the original npm name torlnk. See notices for runtime license texts and Build-licenses.txt for the SDK toolchain.

## Applying the bump

1. Review changed upstream modules. Port the selected files in app/core and refresh upstream.patch. Recheck the storage and upload policies in tools/stage.py against the exact WebTorrent sources. Preserve all notices, including bundled dependencies. Avoid shipping the unrestricted headless endpoints.
2. Verify registry signatures, lock integrity, archive hashes and Alpine signatures on both CPUs. Refresh the approved dependency graph and pins together. Keep only required JavaScript packages, without install scripts. Update the SDK version graph, release notes, OS floor and translations. Include migrations when state changes.
3. In a StartOS packaging workspace with CLI 3.0.0 and SDK 5.0.1, use npm ci --ignore-scripts for the wrapper. TORLINK_INPUTS may point at a verified cache of files named by SHA-256. Run python3 -I -B tools/stage.py, then sh tests/run.sh on an isolated Docker builder supporting both CPUs. This uses a synthetic loopback peer and temporary filesystems only.
4. Run make arm and make x86 serially. Inspect each signed manifest and commitment. Extract each filesystem and inventory it with tools/sbom.py. Check the signed images, both locks, statically linked components, current advisories and all bundled assets. Recheck fixes on every update.
5. On separate disposable StartOS guests, test fresh setup, password rotation, authorization, transfer and sharing, quota and reserve, stopped and running grant loss, restart, upgrades where applicable and encrypted clean restore. Test preserved state and absence of media. Check logs for leakage and obtain independent release clearance. Keep signing materials out of CI.

## Controller build

Use the SDK's JS_BUNDLE hook. The private local npm override replaces the bundled ncc compiler with tools/controller. The SDK default embeds Webpack 5.94.0 (CVE-2025-68157 and CVE-2025-68458). Even a newer ncc can carry old internal dependencies. The local builder uses the pinned TypeScript compiler and includes only statically resolvable controller imports. It records input hashes in ncc-cache/components.json and never runs module code during bundling. The SDK's optional XML file helper and signed-RPC CBOR codec are unused by this controller and unavailable by design. Attempts to invoke them throw. This does not change StartOS package signing or the host's own verification. Review those features before depending on either one. Reconsider the override only after a full audit of a replacement compiler, then rerun the guest checks on both architectures.

Run npm ci --offline --ignore-scripts from a verified cache. The ncc dependency must resolve to the local tools/controller. Run the builder twice and compare both the controller bytes and the input records. Compare the extracted controller with javascript/index.js before generating its SBOM. Include the build notices, the input records and the checked lockfiles with release evidence.

## Runtime resources

The Alpine Node v24.24.0 distribution embeds two unused JS loaders. Its vendored minimatch 10.2.6 and brace-expansion 5.0.9 matched CVE-2026-118764, CVE-2026-140006 and CVE-2026-102276 through 102278. The Amaro WASM includes anyhow 1.0.100 (RUSTSEC-2026-0190). The StartOS build now transpiles the six reviewed local files with the locked TypeScript compiler before packaging. It omits TypeScript sources and disables both optional loaders. The app uses neither glob matching nor runtime TypeScript.

tools/stage.py consumes original pinned APKs. It checks the complete executable and the unique source spans against tools/runtime.json, replaces only those JS resources with fixed-length throwing stubs, and checks each resulting executable. No native instructions or ELF offsets change. This is a modified, application-specific runtime. process.versions reports compile-time versions even for the removed Amaro resource. Original notices are retained. The SBOM records both original provenance and actual runtime content. Test both architectures with tests/run.sh and compare all final bytes, including embedded acorn-walk and both Undici parser modules. Retire the resource replacements once supported upstream builds resolve the advisories and all included code has been reviewed. Never carry offsets or assume new artifacts are equivalent.

## Terminal and actions in revision 1

The UI uses a reviewed subset of Torlink 1.13.0. Check original source hashes in terminal/upstream.json. Reconcile UI adaptations when changing upstream. Archive checksums live in terminal/checksums.json. Include the upstream Torlink MIT notice, the terminal third-party notices and the embedded Yoga layout runtime in the review. Preserve the anonymous sandbox boundary. A browser can request a section, position and viewport. It cannot submit terminal bytes, a shell command or a server path.

Run tests/run.sh against the offline staged image. Test both orders of the first-run actions, upgrading revision 0 with a saved password, changing storage and resetting credentials. Verify that a missing, read-only or unsupported volume cannot become the destination. Inspect both setup tasks after a clean restore. Test keyboard, touch, consent and List in a browser before publication.
