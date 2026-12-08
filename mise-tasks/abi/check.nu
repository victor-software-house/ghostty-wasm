#!/usr/bin/env nu
#MISE description="Verify generated libghostty-vt bindings and wasm declarations match the vendored headers and wasm binaries"

use lib/abi.nu write

def main [] {
    write --check
}
