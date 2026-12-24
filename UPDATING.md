# Updating the upstream version

## Determining the upstream version

The original MIT release is Torlink v1.13.0 at aa26ef8b7cb5c43a44c3157b29df8f221693633a. Compare the tag, contents, authorship and license across the upstream Forgejo repo and GitHub mirror. Preserve the upstream notice and wordmark attribution. This is an independent port. Source and distribution hashes are in build-inputs.json. The shortened core package descriptor retains the original npm name torlnk. See notices for runtime license texts and Build-licenses.txt for the SDK toolchain.

## Applying the bump

1. Review changed upstream modules. Port the selected files in app/core and refresh upstream.patch. Recheck the storage and upload policies in tools/stage.py against the exact WebTorrent sources. Preserve all notices, including bundled dependencies. Avoid shipping the unrestricted headless endpoints.
2. Verify registry signatures, lock integrity, archive hashes and Alpine signatures on both CPUs. Refresh the approved dependency graph and pins together. Keep only required JavaScript packages, without install scripts. Update the SDK version graph, release notes, OS floor and translations. Include migrations when state changes.
3. In a StartOS packaging workspace with CLI 3.0.0 and SDK 5.0.1, use npm ci --ignore-scripts for the wrapper. TORLINK_INPUTS may point at a verified cache of files named by SHA-256. Run python3 -I -B tools/stage.py, then sh tests/run.sh on an isolated Docker builder supporting both CPUs. This uses a synthetic loopback peer and temporary filesystems only.
4. Run make arm and make x86 serially. Inspect each signed manifest and commitment. Extract each filesystem and inventory it with tools/sbom.py. Check the signed images, both locks, statically linked components, current advisories and all bundled assets. Recheck fixes on every update.
5. On separate disposable StartOS guests, test fresh setup, password rotation, authorization, transfer and sharing, quota and reserve, stopped and running grant loss, restart, upgrades where applicable and encrypted clean restore. Test preserved state and absence of media. Check logs for leakage and obtain independent release clearance. Keep signing materials out of CI.
