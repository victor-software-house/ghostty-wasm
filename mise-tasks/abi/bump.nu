#!/usr/bin/env nu
#MISE description="Check upstream Ghostty for a newer signed libghostty-vt release and update all binaries and bindings"
#USAGE flag "--version <version>" help="Pin to a specific upstream X.Y.Z release instead of the latest stable tag"
#USAGE flag "--dry-run" help="Report whether an update is available without modifying files"

use lib/upstream.nu bump

def main [--version: string = '', --dry-run] {
    let ver = if ($version | is-not-empty) {
        $version
    } else if ($env.usage_version? | default '' | is-not-empty) {
        $env.usage_version
    } else {
        $env.GHOSTTY_VT_TARGET_VERSION? | default ''
    }
    let dry = $dry_run or (($env.usage_dry_run? | default 'false') == 'true')
    if $dry {
        bump --version $ver --dry-run
    } else {
        bump --version $ver
    }
}
