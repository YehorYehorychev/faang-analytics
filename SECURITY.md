# Security

[Project overview](README.md) · [Русский](docs/ru/SECURITY.md) · [Українська](docs/uk/SECURITY.md)

The hosted pilot requires an invitation for FACEIT data. Roster matching checks the selected perspective and the file against a completed match. It does not authenticate visitors or grant file access. Only open trusted demos you are allowed to review. Keep the dev server on loopback and secrets and test files out of version control.

[Report a vulnerability privately on GitHub](https://github.com/YehorYehorychev/faang-analytics/security/advisories/new). Include the affected revision, expected behavior, impact and the minimum steps needed to reproduce with fictional data. Redact credentials, cookies, player identities and signed URLs. Do not attach match recordings.

If a credential was exposed, revoke or rotate it through its provider immediately. Removing it from a file alone leaves earlier copies usable.
