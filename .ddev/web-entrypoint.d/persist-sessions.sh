# Persist VS Code Server and AI harness session/config directories across
# container restarts/rebuilds using DDEV's existing `web-cache` volume
# (/mnt/ddev-project-cache), which survives `ddev restart`, `ddev stop`,
# `ddev poweroff` and `ddev utility rebuild` (only removed by `ddev delete`).
#
# Note: DDEV's /start.sh `source`s scripts in web-entrypoint.d/*.sh, so do not
# use `set -e` or `exit` here.

_ddev_persist_sessions() {
  local cache_root="/mnt/ddev-project-cache/sessions"
  local rel target dest parent

  if [ ! -d "/mnt/ddev-project-cache" ] || [ ! -w "/mnt/ddev-project-cache" ]; then
    return 0
  fi

  mkdir -p "$cache_root"

  for rel in \
    ".vscode-server" \
    ".copilot" \
    ".local/share/opencode" \
    ".config/opencode" \
    ".local/share/phpactor" \
    ".claude" \
    ".pi"
  do
    target="${HOME}/${rel}"
    dest="${cache_root}/${rel}"
    parent="$(dirname "$target")"

    mkdir -p "$dest" "$parent"

    if [ -L "$target" ]; then
      continue
    fi

    if [ -d "$target" ]; then
      cp -a "$target/." "$dest/" 2>/dev/null || true
      rm -rf "$target"
    fi

    ln -s "$dest" "$target"
  done
}

_ddev_persist_sessions
unset -f _ddev_persist_sessions
