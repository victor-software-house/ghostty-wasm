#!/usr/bin/env nu
#MISE description="Refresh vendored libghostty-vt C headers and types.schema.json from upstream release tag"

use lib/abi.nu refresh

def main [] {
    refresh
}
