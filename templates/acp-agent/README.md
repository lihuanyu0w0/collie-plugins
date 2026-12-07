# ACP Agent Template

Minimal Collie plugin of `kind: bridge` that registers an ACP engine via `agent_file`.

This is a starter stub. Point `command` / `bins` at a real ACP-capable binary before using it in production.

## Files

- `plugin.json` — schema v2 manifest (`kind: bridge`, `permissions.access`)
- `agent.json` — ACP agent spec (`protocol: "acp"`, string `command`)

## Validate

```bash
collie plugin validate --strict .
```

## Install

From this directory:

```bash
collie plugin add .
```

From the repository pack:

```bash
collie plugin add https://github.com/lihuanyu0w0/collie-plugins --id acp-agent
```

## Customize

1. Change `id` / `name` in both JSON files (keep them aligned).
2. Set `command` to your engine binary and update `bins`.
3. Add flags as needed (`args`, `cwd_flag`, `model_flag`, `effort_flag`).
4. Re-run `collie plugin validate --strict .`.
