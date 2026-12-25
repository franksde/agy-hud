#!/usr/bin/env sh
set -eu

# In default mode everything up to the final exec uses shell builtins alone: the status line is
# redrawn often, and the PATH this hook is started with can be short of more
# than node.

# The `agy -p /usage` that a quota refresh starts sets AGY_HUD_NESTED=1 and
# redraws its own status line several times. Print mode never shows it, so
# drain the payload and leave without starting node.
if [ "${AGY_HUD_NESTED:-}" = 1 ]; then
  # shellcheck disable=SC2034 # read only to consume stdin
  while IFS= read -r PAYLOAD_LINE; do :; done
  exit 0
fi

case $0 in
  */*) SCRIPT_DIR=${0%/*} ;;
  *) SCRIPT_DIR=. ;;
esac
SCRIPT_DIR=$(CDPATH= cd -- "${SCRIPT_DIR:-/}" && pwd)
ROOT_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)

# Antigravity can start this hook without the user's shell profile, so a Node
# installed through a version manager may be missing from PATH. The functions
# below run only in that case.

# The bundle targets Node 18, so an older install is not a node this hook can use.
MIN_NODE_MAJOR=18

has_node() {
  [ -f "$1/node" ] && [ -x "$1/node" ]
}

# Prints $1 when it holds a node.
node_dir() {
  has_node "$1" && printf '%s\n' "$1"
}

# Prints the first line of file $1 without surrounding blanks or a CR, or
# nothing when it cannot be read.
first_line() {
  fl_line=
  if [ -f "$1" ] && [ -r "$1" ]; then
    read -r fl_line < "$1" || :
  fi
  fl_line=${fl_line%"$CR"}
  printf '%s\n' "${fl_line%"${fl_line##*[!	 ]}"}"
}

# Among the directories whose path is $1 followed by a version, prints the one
# with the highest version that has $3/node in it, as <dir>/$3. $2 limits the
# search to that version or its sub-versions ("22" matches 22.11.0, not 2.0.0
# or 220.0.0); empty means any. A leading "v" is ignored on both sides. Names
# that are not versions of at most three parts are skipped, and so are parts
# too long for shell arithmetic and versions below MIN_NODE_MAJOR. The
# comparison is numeric, so 20.10.0 beats 20.9.0, which the glob's own ordering
# gets wrong.
newest_version() {
  nv_want=${2#v}
  nv_best=
  nv_major=0
  nv_minor=0
  nv_patch=0
  for nv_dir in "$1"*; do
    nv_ver=${nv_dir#"$1"}
    nv_ver=${nv_ver#v}
    case $nv_ver in
      '' | *[!0-9.]* | .* | *. | *..* | *.*.*.* | *[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]*) continue ;;
    esac
    case $nv_ver in
      "${nv_want:-$nv_ver}" | "$nv_want".*) ;;
      *) continue ;;
    esac
    nv_a=${nv_ver%%.*}
    [ "$nv_a" -ge "$MIN_NODE_MAJOR" ] || continue
    has_node "$nv_dir/$3" || continue
    nv_rest=${nv_ver#"$nv_a"}
    nv_rest=${nv_rest#.}
    nv_b=${nv_rest%%.*}
    nv_rest=${nv_rest#"$nv_b"}
    nv_rest=${nv_rest#.}
    nv_c=${nv_rest%%.*}
    nv_b=${nv_b:-0}
    nv_c=${nv_c:-0}
    if [ -z "$nv_best" ] ||
      [ "$nv_a" -gt "$nv_major" ] ||
      { [ "$nv_a" -eq "$nv_major" ] && [ "$nv_b" -gt "$nv_minor" ]; } ||
      { [ "$nv_a" -eq "$nv_major" ] && [ "$nv_b" -eq "$nv_minor" ] && [ "$nv_c" -gt "$nv_patch" ]; }; then
      nv_best=$nv_dir
      nv_major=$nv_a
      nv_minor=$nv_b
      nv_patch=$nv_c
    fi
  done
  [ -n "$nv_best" ] && printf '%s\n' "$nv_best/$3"
}

# Like newest_version, but falls back to the highest install when $2 names
# nothing that is installed.
pick_version() {
  if [ -n "$2" ]; then
    newest_version "$1" "$2" "$3" && return 0
  fi
  newest_version "$1" "" "$3"
}

# nvm keeps the default as an alias that can name another alias ("lts/*" ->
# "lts/jod" -> "v22.11.0") or only part of a version ("22"). Follow the chain a
# bounded number of steps, then match what is left against the installs.
nvm_node_dir() {
  nn_name=default
  nn_hops=0
  while [ "$nn_hops" -lt 8 ] && [ -f "$1/alias/$nn_name" ]; do
    nn_name=$(first_line "$1/alias/$nn_name")
    nn_hops=$((nn_hops + 1))
  done
  [ "$nn_hops" -gt 0 ] || nn_name=
  pick_version "$1/versions/node/" "$nn_name" bin
}

# fnm's default alias is a link to the installation itself.
fnm_node_dir() {
  node_dir "$1/aliases/default/bin" && return 0
  newest_version "$1/node-versions/" "" installation/bin
}

find_node_dir() {
  CR=$(printf '\r')
  fd_home=${HOME:-}
  fd_data=${XDG_DATA_HOME:-$fd_home/.local/share}

  # Volta puts shims on PATH, and so can mise, but a shim runs only when its
  # manager has a version configured, which cannot be told without running it.
  # Here and for mise below, use the installs behind them: any of them starts.
  newest_version "${VOLTA_HOME:-$fd_home/.volta}/tools/image/node/" "" bin && return 0

  nvm_node_dir "${NVM_DIR:-$fd_home/.nvm}" && return 0

  if [ -n "${FNM_DIR:-}" ]; then
    fnm_node_dir "$FNM_DIR" && return 0
  else
    for fd_dir in "$fd_data/fnm" "$fd_home/Library/Application Support/fnm" "$fd_home/.fnm"; do
      fnm_node_dir "$fd_dir" && return 0
    done
  fi

  newest_version "${MISE_DATA_DIR:-$fd_data/mise}/installs/node/" "" bin && return 0
  newest_version "${ASDF_DATA_DIR:-$fd_home/.asdf}/installs/nodejs/" "" bin && return 0

  fd_dir=${NODENV_ROOT:-$fd_home/.nodenv}
  pick_version "$fd_dir/versions/" "$(first_line "$fd_dir/version")" bin && return 0

  # n installs into N_PREFIX, which a profile-less start does not carry, so try
  # the two home directories it is usually pointed at as well.
  for fd_dir in "${N_PREFIX:+$N_PREFIX/bin}" "$fd_home/n/bin" "$fd_home/.n/bin" "$fd_home/.local/bin"; do
    [ -n "$fd_dir" ] && node_dir "$fd_dir" && return 0
  done

  # Lets the tests reach the not-found branch on a machine that has a node in
  # one of the fixed directories below.
  [ -z "${AGY_HUD_NO_SYSTEM_NODE:-}" ] || return 1

  # Homebrew links node into <prefix>/bin, and keeps a versioned formula such
  # as node@22 unlinked under <prefix>/opt.
  for fd_dir in "${HOMEBREW_PREFIX:-}" /opt/homebrew /usr/local /home/linuxbrew/.linuxbrew; do
    [ -n "$fd_dir" ] || continue
    node_dir "$fd_dir/bin" && return 0
    newest_version "$fd_dir/opt/node@" "" bin && return 0
  done

  for fd_dir in /usr/bin /snap/bin; do
    node_dir "$fd_dir" && return 0
  done
  return 1
}

ensure_node() {
  if ! command -v node >/dev/null 2>&1; then
    if NODE_DIR=$(find_node_dir); then
      # Appended, so nothing the caller's PATH already resolves changes.
      PATH=${PATH:+$PATH:}$NODE_DIR
      export PATH
    else
      echo "agy-hud: node not found on PATH or in a known version-manager directory" >&2
      exit 127
    fi
  fi
}

# Bun's installer writes to ~/.bun/bin and adds it to PATH in the shell profile,
# which the CLI may not have loaded. Shell builtins only, like the Node lookup.
# Absolute paths only: a relative one would name a program in the workspace.
bun_file() {
  case $1 in
    /*) [ -f "$1" ] && [ -x "$1" ] && printf '%s\n' "$1" ;;
    *) return 1 ;;
  esac
}

find_bun() {
  bun_file "$(command -v bun 2>/dev/null || :)" && return 0
  bun_file "${BUN_INSTALL:+$BUN_INSTALL/bin/bun}" && return 0
  bun_file "${HOME:+$HOME/.bun/bin/bun}" && return 0
  [ -z "${AGY_HUD_NO_SYSTEM_NODE:-}" ] || return 1
  for fb_dir in "${HOMEBREW_PREFIX:-}" /opt/homebrew /usr/local /home/linuxbrew/.linuxbrew; do
    [ -n "$fb_dir" ] && bun_file "$fb_dir/bin/bun" && return 0
  done
  return 1
}

# Sets HUD_BIN, and HUD_CONFIG for Bun: without --config, Bun would run the
# preloads and read the .env of the workspace this hook starts in.
select_runtime() {
  HUD_CONFIG=
  if [ "${AGY_HUD_RUNTIME:-}" = bun ]; then
    if ! HUD_BIN=$(find_bun); then
      echo "agy-hud: bun not found on PATH or in a known install directory" >&2
      exit 127
    fi
    HUD_CONFIG=--config=$ROOT_DIR/bunfig.toml
  else
    ensure_node
    HUD_BIN=node
  fi
}

# Only the opt-in hook uses external tools. The server checks the entire key.
# PATH varies per terminal and only affects how the quota refresh finds agy, so
# it travels with each request instead of selecting another renderer.
dm_select() {
  dm_key=
  dm_relative=
  for dm_value in "$ROOT_DIR" "${HOME:-}" "${XDG_CONFIG_HOME:-}" "${XDG_CACHE_HOME:-}" \
    "${AGY_HUD_CONFIG:-}" "${AGY_HUD_QUOTA_CACHE:-}" "${AGY_HUD_TITLES_DIR:-}"; do
    case $dm_value in ''|/*) ;; *) dm_relative=$PWD ;; esac
    case $dm_value in *'|'*) return 1 ;; esac
    dm_key=$dm_key$dm_value'|'
  done
  for dm_value in "${TZ:-}" "${LANG:-}" "${LC_ALL:-}" "${LC_CTYPE:-}" "${LC_TIME:-}" "$dm_relative" "$HUD_BIN"; do
    case $dm_value in *'|'*) return 1 ;; esac
    dm_key=$dm_key$dm_value'|'
  done
  case $dm_key$PWD$PATH in *[[:cntrl:]]*) return 1 ;; esac
  for dm_file in "$dm_dir"/*.sock.key; do
    [ -f "$dm_file" ] || continue
    if IFS= read -r dm_saved 2>/dev/null <"$dm_file" && [ "$dm_saved" = "$dm_key" ]; then
      DM_SOCK=${dm_file%.key}
      return 0
    fi
  done
  dm_id=$(printf %s "$dm_key" | cksum) || return 1
  DM_SOCK=$dm_dir/${dm_id%% *}.sock
  LC_ALL=C dm_short_path "$DM_SOCK"
}

dm_short_path() {
  [ "${#1}" -le 103 ]
}

dm_cleanup() {
  kill -9 "$dm_timer" 2>/dev/null || :
  wait "$dm_timer" 2>/dev/null || :
  if [ -n "$dm_reader" ]; then
    kill -9 "$dm_reader" 2>/dev/null || :
    wait "$dm_reader" 2>/dev/null || :
  fi
  rm -f "$dm_body"
}

dm_query() {
  # Keep margin over the daemon's 180 ms same-frame quota budget in main.ts.
  if dm_reply=$("$DM_CURL" -q -s --noproxy '*' --max-time 0.4 --unix-socket "$DM_SOCK" \
    -H "X-Agy-Hud-Cwd: $PWD" -H "X-Agy-Hud-Path: $PATH" -H "X-Agy-Hud-Key: $dm_key" \
    --data-binary "@$dm_body" -w '%{http_code}' http://localhost/statusline); then
    case $dm_reply in
      *200) printf '%s' "${dm_reply%200}"; exit 0 ;;
      *422) return 2 ;;
      *) return 1 ;;
    esac
  else
    dm_error=$?
    if [ "$dm_error" = 28 ]; then
      # A slow render can still answer health requests. Avoid a redundant Node start.
      dm_health=$("$DM_CURL" -q -sf --noproxy '*' --max-time 0.075 \
        --unix-socket "$DM_SOCK" http://localhost/health) || return 0
      [ "$dm_health" != agy-hud ]
    else
      [ "$dm_error" = 7 ]
    fi
  fi
}

dm_start() {
  dm_lock=$DM_SOCK.start
  if ! mkdir "$dm_lock" 2>/dev/null; then
    dm_stamp=$(stat -c %Y "$dm_lock" 2>/dev/null || stat -f %m "$dm_lock" 2>/dev/null) || return 1
    dm_now=$(date +%s) || return 1
    case $dm_now$dm_stamp in *[!0-9]*) return 1 ;; esac
    dm_age=$((dm_now - dm_stamp))
    [ "$dm_age" -lt 0 ] || [ "$dm_age" -ge 60 ] || return 1
    rmdir "$dm_lock" 2>/dev/null && mkdir "$dm_lock" 2>/dev/null || return 1
  fi
  if command -v setsid >/dev/null 2>&1; then
    AGY_HUD_DAEMON_SOCKET=$DM_SOCK AGY_HUD_DAEMON_KEY=$dm_key setsid "$HUD_BIN" ${HUD_CONFIG:+"$HUD_CONFIG"} "$ROOT_DIR/dist/agy-hud.js" daemon 3<&- </dev/null >/dev/null 2>&1 &
  else
    # macOS /bin/sh supports job control without a tty. dash alone does not.
    AGY_HUD_DAEMON_SOCKET=$DM_SOCK AGY_HUD_DAEMON_KEY=$dm_key /bin/sh -c 'trap "" HUP; set -m; "$@" daemon &' sh "$HUD_BIN" ${HUD_CONFIG:+"$HUD_CONFIG"} "$ROOT_DIR/dist/agy-hud.js" 3<&- </dev/null >/dev/null 2>&1
  fi
  while [ "$dm_expired" = 0 ]; do
    if [ -S "$DM_SOCK" ] && [ ! -d "$dm_lock" ]; then
      dm_query
      return
    fi
    sleep 0.03
  done
}

dm_complete() {
  LC_ALL=C awk '
    { size += length($0) + 1
      gsub(/\\./, ""); gsub(/"[^"]*"/, "");
      if (index($0, "\"")) exit 1
      opened += gsub(/{/, "")
      closed += gsub(/}/, "")
    }
    END { if (!opened || opened != closed) exit 1; if (size > 262145) exit 2 }
  ' "$dm_body"
}

dm_render() {
  for dm_tool in dd sleep rm mkdir rmdir stat date awk cksum; do
    command -v "$dm_tool" >/dev/null 2>&1 || return 1
  done
  case ${XDG_CACHE_HOME:-} in
    /*) dm_dir=$XDG_CACHE_HOME/agy-hud/d ;;
    *) dm_dir=${HOME:-}/.cache/agy-hud/d ;;
  esac
  [ -d "$dm_dir" ] || mkdir -p -m 700 "$dm_dir" 2>/dev/null || return 1
  dm_body=$dm_dir/.input.$$
  (umask 077; set -C; : >"$dm_body") 2>/dev/null || return 1
  dm_reader=
  dm_expired=0
  # Kill the reader here too. A signal that lands between the loop's check and
  # its wait would otherwise leave wait blocked on a stdin that never closes. A
  # child that has not reached exec yet can lose a TERM, so use KILL throughout.
  trap 'dm_expired=1; [ -z "$dm_reader" ] || kill -9 "$dm_reader" 2>/dev/null || :' USR1
  # One timer covers everything below, including the setup before the first read.
  (sleep 1; [ -f "$dm_body" ] && kill -USR1 "$$") </dev/null >/dev/null 2>&1 &
  dm_timer=$!
  trap dm_cleanup EXIT
  trap 'exit 1' HUP INT TERM
  if ! dm_select; then
    dm_cleanup
    trap - EXIT HUP INT TERM USR1
    return 1
  fi
  exec 3<&0
  dm_read=0
  dm_status=0
  dm_try=1
  dm_previous=0
  while [ "$dm_expired" = 0 ]; do
    dm_read=1
    dd bs=262145 count=1 <&3 >>"$dm_body" 2>/dev/null &
    dm_reader=$!
    [ "$dm_expired" = 0 ] || break
    if ! wait "$dm_reader" 2>/dev/null; then break; fi
    dm_reader=
    [ -s "$dm_body" ] || break
    if [ "$dm_try" = 1 ] && [ -S "$DM_SOCK" ]; then
      dm_status=0
      dm_query || dm_status=$?
      if [ "$dm_status" = 2 ]; then dm_status=0; else dm_try=0; fi
    fi
    if dm_complete; then
      if [ "$dm_status" = 0 ]; then dm_start || :; fi
      break
    elif [ "$?" = 2 ]; then
      break
    fi
    # EOF on malformed JSON must not spin up dd and curl until the deadline.
    dm_size=$(stat -c %s "$dm_body" 2>/dev/null || stat -f %z "$dm_body") || break
    [ "$dm_size" != "$dm_previous" ] || break
    dm_previous=$dm_size
  done
  # Like the bundle's own one-second limit, input that is still incomplete now is
  # given up on. Stdin that nothing has read yet is left for Node.
  [ "$dm_read" = 0 ] || exec 0<"$dm_body"
  exec 3<&-
  dm_cleanup
  trap - EXIT HUP INT TERM USR1
  exec "$HUD_BIN" ${HUD_CONFIG:+"$HUD_CONFIG"} "$ROOT_DIR/dist/agy-hud.js" statusline
}

select_runtime
if [ "${AGY_HUD_DAEMON:-}" = 1 ] && [ -z "${AGY_HUD_TITLE:-}${AGY_HUD_GIT_BRANCH:-}" ]; then
  DM_CURL=$(command -v curl 2>/dev/null || { [ -z "${AGY_HUD_NO_SYSTEM_CURL:-}" ] && [ -x /usr/bin/curl ] && printf /usr/bin/curl; } || :)
  if [ -n "$DM_CURL" ]; then
    dm_render || :
  fi
fi
exec "$HUD_BIN" ${HUD_CONFIG:+"$HUD_CONFIG"} "$ROOT_DIR/dist/agy-hud.js" statusline
