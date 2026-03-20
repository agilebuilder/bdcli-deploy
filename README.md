# bdcli

`bdcli` is a Node.js CLI for project-local build and deploy workflows. It looks for deployment config in the current directory tree, runs a build command, uploads artifacts over SSH/SFTP, and executes remote deployment commands.

## Commands

```bash
bdcli init
bdcli init --with-local
bdcli build
bdcli doctor
bdcli doctor --env production
bdcli deploy staging
bdcli deploy production --dry-run
bdcli deploy production --skip-build
```

## Config files

- `/.deploy.config.json`: required primary config
- `/.deploy.local.json`: optional local override config

Merge rules:

- objects: deep merge
- arrays: override completely
- scalar values: local overrides primary

`/.deploy.local.json` is ignored by git in this repository.

## Config example

```json
{
  "version": 1,
  "project": "my-app",
  "build": {
    "command": "npm run build",
    "output": "dist"
  },
  "deploy": {
    "strategy": "upload",
    "uploadMode": "archive",
    "cleanRemoteBeforeUpload": false
  },
  "environments": {
    "staging": {
      "enable": true,
      "remotePath": "/var/www/my-app-staging",
      "beforeUpload": [
        "mkdir -p /var/www/my-app-staging"
      ],
      "afterUpload": [
        "echo deployment complete"
      ]
    },
    "production": {
      "enable": false,
      "remotePath": "/var/www/my-app",
      "beforeUpload": [
        "mkdir -p /var/www/my-app"
      ],
      "afterUpload": [
        "pm2 reload my-app"
      ]
    }
  }
}
```

Optional local override:

```json
{
  "environments": {
    "staging": {
      "host": "127.0.0.1",
      "port": 22,
      "username": "deploy",
      "privateKey": "C:/Users/your-name/.ssh/id_rsa"
    },
    "production": {
      "host": "127.0.0.1",
      "port": 22,
      "username": "deploy",
      "privateKey": "C:/Users/your-name/.ssh/id_rsa"
    }
  }
}
```

## Config fields

- `version`: config version for future compatibility
- `project`: project name used in logs
- `build.command`: local shell command for building the project
- `build.output`: local artifact directory whose contents are deployed
- `deploy.strategy`: currently only `upload`
- `deploy.uploadMode`: `archive` or `direct`, default `archive`
- `deploy.cleanRemoteBeforeUpload`: clear target directory contents before upload
- `environments.<name>.enable`: when `false`, deployment is blocked
- `environments.<name>.host`: SSH host
- `environments.<name>.port`: SSH port, default `22`
- `environments.<name>.username`: SSH username
- `environments.<name>.password`: optional password auth
- `environments.<name>.privateKey`: optional path to private key file
- `environments.<name>.passphrase`: optional key passphrase
- `environments.<name>.remotePath`: remote upload directory
- `environments.<name>.beforeUpload`: remote commands before upload
- `environments.<name>.afterUpload`: remote commands after upload

## Notes

- `bdcli deploy <env>` fails when `enable` is `false`
- deploy uploads and extracts the contents inside `build.output`, not the outer directory itself. For example, `dist/index.html` is deployed as `<remotePath>/index.html`, not `<remotePath>/dist/index.html`
- clean mode refuses `/` and remote paths shallower than 3 levels, and clears contents instead of deleting the directory itself
- `bdcli doctor` validates config and attempts SSH connection
- `bdcli init --with-local` creates both config files
- config discovery walks upward from the current working directory until it finds `/.deploy.config.json`
