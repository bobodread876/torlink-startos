<p align="center"><img src="icon.svg" alt="Torlink" width="150"></p>

# Torlink on StartOS

An independent browser interface for [Torlink](https://git.bairon.dev/baairon/torlink). See [first run](instructions.md), [build and update procedure](UPDATING.md) and [security](SECURITY.md). This port supports a subset of the terminal client. Only transfer content you have the right to distribute.

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

## Image and Container Runtime

Torlink 1.13.0 for StartOS 0.4.3, ARM64 and x86_64. A scratch image contains Node 24, Alpine 3.24 runtime libraries, the selected MIT Torlink core, its Ink library components and an isolated xterm.js display. The short root initializer prepares private folders and password verification data. The server runs as UID 10001. The credentials action uses a temporary container without media. Upstream notices are in [notices](notices). See the [source patch](upstream.patch) and [dependency changes](tools/stage.py).

## Volume and Data Layout

State mounts at /state. The settings volume is SDK-managed. Internal media or one explicitly selected writable local or attached volume mounts at /media. The private torlink directory holds a random .volume marker and one folder per info hash. Files use numbered basenames. External storage must support Unix permissions. Builds of StartOS that omit the grant kind can use only internal storage. Share this volume only with Torlink.

Quota counts projected payload bytes across all drives. Before admission, the current filesystem must also have room for remaining pieces, the reserve and 64 MiB extra. Piece writes check again. The state drive needs 256 MiB free. These are application limits. Other services can still consume space.

## File Models

The stopped configuration action writes settings/storage.json (volume ID) and state/access (salt and scrypt verifier). The runtime atomically replaces state/library.json with limits, drive identities, sanitized torrent metadata and status. It rechecks pieces on resume. Manual edits are unsupported.

## Dependencies

No dependent StartOS services.

## Network Access and Interfaces

StartOS provides the HTTPS web interface backed by port 9161. The UI requires a password, scoped session cookie and authenticated JSON requests. The standalone serve API is not exposed. Downloads use public IPv4 DHT and TCP peer sockets. No router port mapping or published peer interface. Other peers can observe IP addresses and hashes. Discovery and protocol metadata exchange may occur with seeding off. Uploading file pieces requires an explicit timed opt-in after completion.

## Installation and First-Run Flow

On a new install, choose storage and create a password while stopped. Either order works. Save the password, start Torlink and open the HTTPS address. See [instructions](instructions.md).

## Actions

**Choose download storage** selects a volume by grant ID. Existing files stay on their original drive and the password stays the same.

**Create or reset password** generates a new password and shows it once. This action mounts only the private state directory. The download drive may be disconnected. Stop Torlink before either action.

## Tasks

Fresh installs have two tasks. Existing installations retain both settings. Missing or revoked grants prevent startup. The UI manages quota and free-space reserve.

## Health Checks

The web check verifies that the process can read the selected mount and marker. It does not imply there are reachable peers or room for another download.

## Backups and Restore

Only settings and state enter the default backup. Private metadata can identify files. Protect the backup accordingly. Follow [storage and recovery](instructions.md#storage-and-recovery) for separate media copies. An empty restored internal folder is initialized only when empty and privately owned. Shared drives must match both grant and marker.

## Limitations and Differences

Torlink's TorrentEngine and HTTP bearer guard sit behind a restricted controller. This package omits arbitrary filesystem paths, remote URL fetching, search, trackers, private torrents, uTP, web seeds, local discovery, WebRTC and NAT traversal. DHT-only availability varies. Canonical public v1 metadata up to 512 KiB, 256 ordinary nonempty files, 16 KiB–8 MiB power-of-two pieces, 64 library entries, one transfer at a time. Resume requires confirmation. Keep a dedicated shared volume for files you need to move. No automatic eviction or in-app deletion. This service provides no anonymity.

## Quick Reference for AI Consumers

```yaml
package_id: torlink
image: torlink
architectures: [aarch64, x86_64]
subcontainers: [torlink, credentials]
volumes: {state: private, settings: private, media: excluded-from-backup}
file_models: [settings/storage.json, state/access, state/library.json]
startos_managed_env_vars: [TORLINK_VOLUME, TORLINK_LABEL]
dependencies: []
interfaces: {ui: 9161}
actions: [configure-storage, set-password]
tasks: [configure-storage, set-password]
health_checks: [torlink]
```
