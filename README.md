# Screeps telemetry archive

This branch is dedicated to periodic Screeps Memory backups produced by the GitHub Actions workflow on main.

- Encrypted full Memory archives use the SCT1 AES-256-GCM format.
- Matching summary JSON files contain selected room economy history without creep names.
- Decryption requires the private TELEMETRY_ENCRYPTION_KEY Actions secret.

Do not store encryption keys or unencrypted Memory snapshots on this branch.
