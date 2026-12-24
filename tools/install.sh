#!/usr/bin/env sh
# Installs Pixel Flotilla and Matrix Falls into the Herdr app's home (real files: Herdr loads images and
# reloads mods only from real files inside its home). Run it again after a `git pull`.
#
#   tools/install.sh                 layouts, themes and mods
#   tools/install.sh --integrations  also links the Claude Code activity hook to ~/.claude/hooks
#                                    and the /zaplanuj agenda skill to ~/.claude/skills
set -eu

repo=$(cd "$(dirname "$0")/.." && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}

if [ ! -d "$home" ]; then
  echo "No Herdr app home at $home (start Herdr once, or set HERDR_APP_HOME)." >&2
  exit 1
fi

mkdir -p "$home/layouts" "$home/themes" "$home/mods/pixel-flotilla" "$home/mods/pixel-flotilla-spaces" "$home/mods/pixel-flotilla-agenda" "$home/mods/matrix-falls"
cp "$repo/layouts/Pixel-Flotilla.json" "$repo/layouts/Pixel-Flotilla.png" \
  "$repo/layouts/Pixel-Flotilla-Compact.json" "$repo/layouts/Pixel-Flotilla-Compact.png" \
  "$repo/layouts/Matrix-Falls.json" "$repo/layouts/Matrix-Falls.png" "$home/layouts/"
cp "$repo/themes/Pixel-Flotilla.json" "$repo/themes/Matrix-Falls.json" "$home/themes/"
cp -R "$repo/mods/pixel-flotilla/." "$home/mods/pixel-flotilla/"
cp -R "$repo/mods/pixel-flotilla-spaces/." "$home/mods/pixel-flotilla-spaces/"
cp -R "$repo/mods/pixel-flotilla-agenda/." "$home/mods/pixel-flotilla-agenda/"
cp -R "$repo/mods/matrix-falls/." "$home/mods/matrix-falls/"
echo "Installed into $home"

if command -v herdr-app >/dev/null 2>&1; then
  herdr-app check "$home/mods/pixel-flotilla"
  herdr-app check "$home/mods/pixel-flotilla-spaces"
  herdr-app check "$home/mods/pixel-flotilla-agenda"
  herdr-app check "$home/mods/matrix-falls"
fi

if [ "${1:-}" = "--integrations" ]; then
  mkdir -p "$HOME/.claude/hooks"
  ln -sfn "$repo/integrations/claude-code/pixel-flotilla-activity.py" "$HOME/.claude/hooks/pixel-flotilla-activity.py"
  echo "Linked ~/.claude/hooks/pixel-flotilla-activity.py"
  mkdir -p "$HOME/.claude/skills"
  ln -sfn "$repo/integrations/claude-code/skills/zaplanuj" "$HOME/.claude/skills/zaplanuj"
  echo "Linked ~/.claude/skills/zaplanuj (the agenda skill)"
  echo "Now register it in ~/.claude/settings.json (see README: Activity hook)."
fi

echo 'Switch to it: herdr-app do layout.switch --name Pixel-Flotilla (or Matrix-Falls)'
