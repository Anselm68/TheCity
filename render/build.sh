#!/bin/sh
# Build the Blood renderer to client/assets/city.wasm (served at /assets/city.wasm).
set -e
export PATH="$HOME/.blood/bin:$PATH"
cd "$(dirname "$0")"
blood check
blood build --target wasm32-unknown --emit cdylib -o ../client/assets/city.wasm
ls -la ../client/assets/city.wasm
