# Contributing

Keep plugins small, explicit, and easy to validate.

## Directory layout

- One plugin per directory under `templates/` or `plugins/`.
- Every plugin directory must contain `plugin.json`.
- ACP engine bridges also need `agent.json`, referenced by `plugin.json` via `agent_file`.
- Multi-plugin git installs are indexed by root `collie-plugins.json`:

```json
{
  "plugins": [
    "templates/acp-agent/plugin.json"
  ]
}
```

Paths in the pack index must point at a `plugin.json` file.

## `plugin.json` contract (schema v2)

Required / expected fields:

| Field | Notes |
| --- | --- |
| `schema_version` | Use `2`. |
| `id` | Stable id: `^[a-z0-9][a-z0-9:_.-]{0,63}$` |
| `name` | Human-readable name |
| `description` | Required |
| `version` | SemVer string |
| `kind` | `service`, `provider`, or `bridge` |
| `permissions.access` | Required for v2: `read_only` or `read_write` |
| `min_collie_version` | Recommended for v2 (SemVer, e.g. `0.3.5`) |
| `agent_file` | For ACP bridges: relative path to `agent.json` |

Optional but common: `subtitle`, `author`, `license`, `icon`, `requires.os`.

Strict validation rejects unknown top-level manifest fields.

### ACP bridge `agent.json`

Referenced by `agent_file`. Minimal shape:

```json
{
  "id": "acp-agent",
  "name": "ACP Agent Template",
  "description": "Minimal ACP engine bridge template.",
  "protocol": "acp",
  "command": "acp-agent",
  "bins": ["acp-agent"]
}
```

Rules aligned with Collie:

- `protocol` must be `"acp"` or `"tui"`.
- `command` is a string (binary name or path), not an argv array.
- Optional helpers: `args`, `bins`, `cwd_flag`, `model_flag`, `effort_flag`, `env`.

## Minimal dependencies

- Prefer zero runtime deps in templates.
- If a binary is required, declare it in `bins` and document how to provide it.
- Do not embed secrets, tokens, machine-local paths, or private hostnames.

## Acceptance checklist

Before opening a PR:

1. `collie plugin validate --strict <plugin-dir>` passes.
2. Pack index entry (if any) points at `.../plugin.json` and validates from the repo root.
3. Install preview works: `collie plugin add <path-or-git-url> --id <id>` (use `--yes` only in automation).
4. README / template docs use only public install commands and public URLs.
5. No credentials, private paths, or non-public infrastructure references in tracked files.

## Style

- English docs, short and concrete.
- One concern per plugin.
- Templates should be installable stubs, not full product forks.
