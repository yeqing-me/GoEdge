#!/bin/sh
# Install the latest MySQL Community Server LTS release from the official MySQL website and CDN.

set -eu

TARGET_DIR="/usr/local/mysql"
MY_CNF="/etc/my.cnf"
MAIN_PAGE_URL="https://dev.mysql.com/downloads/mysql/"
CDN_BASE_URL="https://cdn.mysql.com/Downloads"

TMP_DIR=""

log() {
    printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*"
}

die() {
    printf '[%s] ERROR: %s\n' "$(date '+%H:%M:%S')" "$*" >&2
    exit 1
}

cleanup() {
    if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
        rm -rf -- "$TMP_DIR"
    fi
}

if command -v curl >/dev/null 2>&1; then
    http_get() {
        curl -fsSL --connect-timeout 10 --max-time 60 "$1"
    }
    http_download() {
        curl -fL --connect-timeout 15 --max-time 1800 --retry 3 -o "$2" "$1"
    }
elif command -v wget >/dev/null 2>&1; then
    http_get() {
        wget -q -O - --timeout=30 --tries=3 "$1"
    }
    http_download() {
        wget -q -O "$2" --timeout=60 --tries=3 "$1"
    }
else
    die "'curl' or 'wget' command not found"
fi

# Check permissions and platform
[ "$(id -u)" = "0" ] || die "please run as root"
[ "$(uname -s)" = "Linux" ] || die "only Linux is supported"

case "$(uname -m)" in
    x86_64|amd64)
        MYSQL_ARCH="x86_64"
        ;;
    aarch64|arm64|armv8b|armv8l)
        MYSQL_ARCH="aarch64"
        ;;
    *)
        die "arch '$(uname -m)' is not supported"
        ;;
esac

# Check whether mysqld is running
old_pid=""
for comm_file in /proc/[0-9]*/comm; do
    [ -r "$comm_file" ] || continue
    if comm_name=$(cat "$comm_file" 2>/dev/null) && [ "$comm_name" = "mysqld" ]; then
        old_pid=${comm_file#/proc/}
        old_pid=${old_pid%/comm}
        break
    fi
done
[ -z "$old_pid" ] || die "there is already a running mysql server process, pid: '$old_pid'"

# Check target dir
if [ -e "$TARGET_DIR" ]; then
    [ -d "$TARGET_DIR" ] || die "'$TARGET_DIR' should be a directory"
    if [ -n "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]; then
        die "target dir '$TARGET_DIR' already exists and not empty"
    fi
    rmdir "$TARGET_DIR" || die "clean target dir '$TARGET_DIR' failed"
fi

# Check and install tar command
if ! command -v tar >/dev/null 2>&1; then
    log "installing 'tar' command ..."
    if command -v dnf >/dev/null 2>&1; then
        dnf -y install tar >/dev/null 2>&1 || true
    elif command -v yum >/dev/null 2>&1; then
        yum -y install tar >/dev/null 2>&1 || true
    elif command -v apt-get >/dev/null 2>&1; then
        apt-get -y install tar >/dev/null 2>&1 || true
    fi
    command -v tar >/dev/null 2>&1 || die "could not find 'tar' command in this system"
fi

for cmd_name in tar chown sh; do
    command -v "$cmd_name" >/dev/null 2>&1 || die "could not find '$cmd_name' command in this system"
done

groupadd_exe=""
for cmd_name in groupadd addgroup; do
    if cmd_path=$(command -v "$cmd_name" 2>/dev/null); then
        groupadd_exe="$cmd_path"
        break
    fi
done
[ -n "$groupadd_exe" ] || die "could not find 'groupadd' command in this system"

useradd_exe=""
for cmd_name in useradd adduser; do
    if cmd_path=$(command -v "$cmd_name" 2>/dev/null); then
        useradd_exe="$cmd_path"
        break
    fi
done
[ -n "$useradd_exe" ] || die "could not find 'useradd' command in this system"

# Find the latest LTS version from official MySQL download page
log "checking mysql latest LTS version ..."
main_page=$(http_get "$MAIN_PAGE_URL") || die "check latest version failed: $MAIN_PAGE_URL"

lts_versions=$(printf '%s' "$main_page" \
    | tr '\n' ' ' \
    | grep -oE '<option[^>]*>[^<]*</option>' \
    | grep 'LTS' \
    | sed 's/<option[^>]*>//; s#</option>##' \
    | sed 's/[Ll][Tt][Ss].*$//; s/^[[:space:]]*//; s/[[:space:]]*$//' \
    | grep -E '^[0-9]+(\.[0-9]+)+$' || true)
[ -n "$lts_versions" ] || die "could not find MySQL LTS version from $MAIN_PAGE_URL"

latest_version=$(printf '%s\n' "$lts_versions" \
    | sort -t. -k1,1n -k2,2n -k3,3n -k4,4n \
    | tail -n 1)
[ -n "$latest_version" ] || die "could not determine latest MySQL LTS version"

series_version=$(printf '%s' "$latest_version" | cut -d. -f1-2)
log "found latest LTS version: v$latest_version"

# Find the Linux Generic archive on official MySQL download page
files_page_url="https://dev.mysql.com/downloads/mysql/${series_version}.html?tpl=files&os=2&version=${series_version}"
files_page=$(http_get "$files_page_url") || die "check installer file list failed: $files_page_url"

version_re=$(printf '%s' "$latest_version" | sed 's/[.]/\\./g')
filename=$(printf '%s' "$files_page" \
    | grep -oE "mysql-${version_re}-linux-glibc[0-9.]+-${MYSQL_ARCH}-minimal\\.tar\\.xz" \
    | sort -u \
    | head -n 1 || true)
if [ -z "$filename" ]; then
    filename=$(printf '%s' "$files_page" \
        | grep -oE "mysql-${version_re}-linux-glibc[0-9.]+-${MYSQL_ARCH}\\.tar\\.xz" \
        | sort -u \
        | head -n 1 || true)
fi
[ -n "$filename" ] || die "could not find MySQL $latest_version archive for $MYSQL_ARCH"

expected_md5=$(printf '%s\n' "$files_page" \
    | grep -A 3 -F "($filename)" \
    | grep -oE 'MD5: <code[^>]*>[0-9a-fA-F]{32}' \
    | head -n 1 \
    | sed 's/.*>//' || true)

download_url="${CDN_BASE_URL}/MySQL-${series_version}/${filename}"
log "downloading from url '$download_url' ..."

# Check system libraries
if command -v apt-get >/dev/null 2>&1 && command -v dpkg >/dev/null 2>&1; then
    apt_install_one() {
        desc="$1"
        shift
        for pkg in "$@"; do
            if dpkg -s "$pkg" >/dev/null 2>&1; then
                log "$desc: '$pkg' already installed"
                return 0
            fi
        done
        for pkg in "$@"; do
            log "installing '$pkg' ..."
            if apt-get -y install "$pkg" >/dev/null 2>&1; then
                return 0
            fi
        done
        return 1
    }

    apt_install_one "libaio" libaio1 libaio1t64 || die "install libaio failed"
    apt_install_one "libncurses" libncurses5 libncurses6 || die "install libncurses failed"
    apt_install_one "libnuma" libnuma1 || log "WARN: install libnuma failed"
elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
    if command -v dnf >/dev/null 2>&1; then
        pkg_manager="dnf"
    else
        pkg_manager="yum"
    fi
    for pkg in libaio ncurses-libs ncurses-compat-libs numactl-libs; do
        log "checking $pkg ..."
        "$pkg_manager" -y install "$pkg" >/dev/null 2>&1 || true
    done

    link_lib() {
        link_target="$1"
        link_prefix="$2"
        [ -e "$link_target" ] && return 0
        latest_lib=""
        latest_version=""
        for lib_file in "$link_prefix"*; do
            [ -e "$lib_file" ] || continue
            lib_version=${lib_file#"$link_prefix"}
            if [ -z "$latest_lib" ] || [ "$(printf '%s\n%s\n' "$latest_version" "$lib_version" | sort -V | tail -n 1)" = "$lib_version" ]; then
                latest_lib="$lib_file"
                latest_version="$lib_version"
            fi
        done
        if [ -n "$latest_lib" ]; then
            log "link '$latest_lib' to '$link_target'"
            ln -s "$latest_lib" "$link_target" || true
        fi
    }

    link_lib "/usr/lib64/libncurses.so.5" "/usr/lib64/libncurses.so."
    link_lib "/usr/lib64/libtinfo.so.5" "/usr/lib64/libtinfo.so."
fi

ensure_libaio_link() {
    if [ "$MYSQL_ARCH" = "x86_64" ]; then
        lib_dirs="/usr/lib/x86_64-linux-gnu /lib/x86_64-linux-gnu"
    else
        lib_dirs="/usr/lib/aarch64-linux-gnu /lib/aarch64-linux-gnu"
    fi
    lib_dirs="$lib_dirs /usr/lib64 /usr/lib /lib /usr/local/lib"

    for dir_path in $lib_dirs; do
        if [ -e "$dir_path/libaio.so.1" ]; then
            return 0
        fi
    done

    for dir_path in $lib_dirs; do
        if [ -e "$dir_path/libaio.so.1t64" ]; then
            if ln -s libaio.so.1t64 "$dir_path/libaio.so.1"; then
                log "link '$dir_path/libaio.so.1t64' to '$dir_path/libaio.so.1'"
                if command -v ldconfig >/dev/null 2>&1; then
                    ldconfig >/dev/null 2>&1 || true
                fi
            else
                log "WARN: failed to create link '$dir_path/libaio.so.1'"
            fi
            return 0
        fi
    done
}
ensure_libaio_link

# Create 'mysql' user group
if ! grep -q '^mysql:' /etc/group 2>/dev/null; then
    log "adding 'mysql' user group ..."
    "$groupadd_exe" mysql || die "add 'mysql' user group failed"
fi

# Create 'mysql' user
if ! grep -q '^mysql:' /etc/passwd 2>/dev/null; then
    log "adding 'mysql' user ..."
    case "$useradd_exe" in
        *useradd)
            "$useradd_exe" mysql -g mysql || die "add 'mysql' user failed"
            ;;
        *)
            "$useradd_exe" -S -G mysql mysql || die "add 'mysql' user failed"
            ;;
    esac
fi

TMP_DIR=$(mktemp -d /tmp/install-mysql.XXXXXX) || die "create temporary directory failed"
trap cleanup EXIT INT TERM

archive_file="$TMP_DIR/$filename"
http_download "$download_url" "$archive_file" || die "download failed: $download_url"

if [ -n "$expected_md5" ] && command -v md5sum >/dev/null 2>&1; then
    actual_md5=$(md5sum "$archive_file" | awk '{print $1}' | tr 'A-F' 'a-f')
    expected_md5=$(printf '%s' "$expected_md5" | tr 'A-F' 'a-f')
    if [ "$actual_md5" != "$expected_md5" ]; then
        die "md5 mismatch: expected '$expected_md5', got '$actual_md5'"
    fi
    log "md5 verified"
fi

log "extracting installer file ..."
tar -xJf "$archive_file" -C "$TMP_DIR" || die "extract installer file '$archive_file' failed"
rm -f "$archive_file"

base_dir=""
for dir_path in "$TMP_DIR"/mysql-*; do
    if [ -d "$dir_path" ]; then
        base_dir="$dir_path"
        break
    fi
done
[ -n "$base_dir" ] || die "could not find mysql installer directory from '$TMP_DIR'"

# Create data dir
data_dir="$base_dir/data"
mkdir -p "$data_dir" || die "create data dir '$data_dir' failed"
chown mysql:mysql "$data_dir" || die "chown data dir '$data_dir' failed"

# Backup and write my.cnf
if [ -e "$MY_CNF" ]; then
    mv "$MY_CNF" "$MY_CNF.$(date '+%Y%m%d%H%M%S')" || die "backup '$MY_CNF' failed"
fi

memory_g=1
if [ -r /proc/meminfo ]; then
    memory_kb=$(awk '/^MemTotal:/ {print $2; exit}' /proc/meminfo)
    if [ -n "$memory_kb" ]; then
        memory_g=$((memory_kb / 1024 / 1024 / 2))
        if [ "$memory_g" -lt 1 ]; then
            memory_g=1
        fi
    fi
fi

write_my_cnf() {
    cnf_base_dir="$1"
    cnf_data_dir="$2"
    cat >"$MY_CNF" <<EOF
[mysqld]
port=3306
basedir="$cnf_base_dir"
datadir="$cnf_data_dir"

max_connections=256
innodb_flush_log_at_trx_commit=2
max_prepared_stmt_count=65535
binlog_cache_size=1M
binlog_stmt_cache_size=1M
thread_cache_size=32
binlog_expire_logs_seconds=604800
innodb_sort_buffer_size=8M
innodb_buffer_pool_size=${memory_g}G
EOF
    chmod 0644 "$MY_CNF" || true
}

write_my_cnf "$base_dir" "$data_dir"

# Initialize MySQL
log "initializing mysql ..."
if init_output=$("$base_dir/bin/mysqld" --initialize --user=mysql 2>&1); then
    :
else
    printf '%s\n' "$init_output" >&2
    die "initialize failed"
fi

generated_password=$(printf '%s\n' "$init_output" \
    | sed -n 's/.*temporary password is .*: \(.*\)$/\1/p' \
    | tail -n 1 \
    | tr -d '\r' \
    | sed 's/[[:space:]]*$//')
if [ -z "$generated_password" ]; then
    printf '%s\n' "$init_output" >&2
    die "initialize succeeded, but could not find generated password"
fi

password_file="$base_dir/generated-password.txt"
printf '%s' "$generated_password" >"$password_file" || die "write password file failed"
chmod 0644 "$password_file" || true

# Move files to target dir
log "moving files to target dir ..."
mkdir -p "$(dirname "$TARGET_DIR")" || die "create parent dir of '$TARGET_DIR' failed"
mv "$base_dir" "$TARGET_DIR" || die "move '$base_dir' to '$TARGET_DIR' failed"
base_dir="$TARGET_DIR"
password_file="$base_dir/generated-password.txt"

write_my_cnf "$base_dir" "$base_dir/data"

# Start MySQL
log "starting mysql ..."
mysqld_log="$TMP_DIR/mysqld.log"
if command -v nohup >/dev/null 2>&1; then
    nohup "$base_dir/bin/mysqld_safe" --user=mysql >"$mysqld_log" 2>&1 </dev/null &
else
    "$base_dir/bin/mysqld_safe" --user=mysql >"$mysqld_log" 2>&1 </dev/null &
fi

is_port_listening() {
    for net_file in /proc/net/tcp /proc/net/tcp6; do
        [ -r "$net_file" ] || continue
        if awk 'FNR > 1 && $2 ~ /:0CEA$/ && $4 == "0A" { found = 1 } END { exit !found }' "$net_file"; then
            return 0
        fi
    done
    return 1
}

try_count=0
while [ "$try_count" -lt 30 ]; do
    if is_port_listening; then
        break
    fi
    sleep 1
    try_count=$((try_count + 1))
done

if ! is_port_listening; then
    if [ -f "$mysqld_log" ]; then
        cat "$mysqld_log" >&2
    fi
    die "starting mysql failed"
fi
sleep 1

# Change root password
new_password=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
[ -n "$new_password" ] || die "generate new password failed"

log "changing mysql password ..."
if change_output=$("$base_dir/bin/mysql" \
    --host="127.0.0.1" \
    --user=root \
    --password="$generated_password" \
    --execute="ALTER USER 'root'@'localhost' IDENTIFIED BY '$new_password';" \
    --connect-expired-password 2>&1); then
    :
else
    printf '%s\n' "$change_output" >&2
    die "change password failed"
fi

printf '%s' "$new_password" >"$password_file" || die "write generated file failed"
chmod 0644 "$password_file" || true

# Create link to mysql client command
client_exe="/usr/local/bin/mysql"
if [ ! -e "$client_exe" ] && [ ! -L "$client_exe" ]; then
    mkdir -p /usr/local/bin || true
    if ln -s "$base_dir/bin/mysql" "$client_exe"; then
        log "created symbolic link '$client_exe' to '$base_dir/bin/mysql'"
    else
        log "WARN: failed to create symbolic link '$client_exe' to '$base_dir/bin/mysql'"
    fi
fi

# Install systemd service
install_service() {
    command -v systemctl >/dev/null 2>&1 || return 0
    log "registering systemd service ..."

    if bash_path=$(command -v bash 2>/dev/null); then
        start_cmd="$bash_path -c \"$base_dir/support-files/mysql.server start\""
    else
        start_cmd="$base_dir/support-files/mysql.server start"
    fi

    mkdir -p /etc/systemd/system || return 1
    cat >/etc/systemd/system/mysqld.service <<EOF || return 1
### BEGIN INIT INFO
# Provides: mysql
# Required-Start: \$local_fs \$network \$remote_fs
# Should-Start: ypbind nscd ldap ntpd xntpd
# Required-Stop: \$local_fs \$network \$remote_fs
# Default-Start:  2 3 4 5
# Default-Stop: 0 1 6
# Short-Description: start and stop MySQL
# Description: MySQL is a very fast and reliable SQL database engine.
### END INIT INFO

[Unit]
Description=MySQL Service
Before=shutdown.target
After=network-online.target

[Service]
Type=simple
Restart=on-failure
RestartSec=5s
RemainAfterExit=yes
ExecStart=$start_cmd
ExecStop=$base_dir/support-files/mysql.server stop
ExecRestart=$base_dir/support-files/mysql.server restart
ExecStatus=$base_dir/support-files/mysql.server status
ExecReload=$base_dir/support-files/mysql.server reload

[Install]
WantedBy=multi-user.target
EOF
    chmod 0644 /etc/systemd/system/mysqld.service || true
    systemctl enable mysqld.service >/dev/null 2>&1 || return 1
    return 0
}

if ! install_service; then
    log "WARN: install service failed"
fi

log "finished"
printf '\nMySQL installed successfully\n'
printf 'Directory: %s\n' "$TARGET_DIR"
printf 'User: root\n'
printf 'password: %s\n' "$new_password"
