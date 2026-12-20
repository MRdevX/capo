# Cloud sessions

Cloud sessions (claude.ai/code, the mobile app) start on a fresh VM with no `~/.claude`, so each project carries what it needs ([HR-0007](../../docs/decisions/0007-cloud-sessions.md)).

1. Once per account, create an environment at claude.ai/code called `house`. Set network to **Limited** with package managers allowed, upload [`setup.sh`](setup.sh) as the setup script, and add:

   ```text
   BASH_DEFAULT_TIMEOUT_MS=600000
   BASH_MAX_TIMEOUT_MS=1800000
   ```

   Re-upload the script whenever you change it.
2. `sync` copies `.agents/cloud-session-start.sh` into each project. Hook it up in the project's `.claude/settings.json`:

   ```json
   {
     "hooks": {
       "SessionStart": [
         { "matcher": "startup", "hooks": [{ "type": "command", "command": "bash \"$CLAUDE_PROJECT_DIR/.agents/cloud-session-start.sh\"", "timeout": 600 }] }
       ]
     }
   }
   ```

   Anything only that project needs goes in its `cloud:session` script.
3. Install the Claude GitHub App on the repo, or run `/web-setup` once.
