# Security Policy

## Reporting a vulnerability

Contact the package maintainer privately through the channel that supplied the build. If enabled, use [private reporting](https://github.com/bobodread876/torlink-startos/security/advisories/new). For problems affecting the original client, follow upstream's private reporting policy. Include StartOS and package versions, the impact and steps using synthetic data. Never include credentials, live magnets, private files, IP addresses or unredacted logs.

Keep the web interface private. Only use trusted dedicated volumes. Torlink does not anonymize peer traffic. Treat downloaded files as untrusted. Verified pieces prove consistency with the supplied metadata, not a file's origin or safety.

The package uses a reduced Node runtime with two optional builtins disabled. See UPDATING.md for the resource hashes, regression checks and retirement criteria. Reports are scoped to specific release hashes and database dates. They do not prove the absence of vulnerabilities.
