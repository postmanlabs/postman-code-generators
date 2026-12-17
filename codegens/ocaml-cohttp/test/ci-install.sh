#!/bin/bash
set -ev

echo "Installing dependencies required for tests in codegens/ocaml-cohttp"
sudo apt-get update
sudo apt-get install -y ocaml opam libssl-dev libgmp-dev pkg-config
opam init -y --disable-sandboxing --bare
opam switch create ci ocaml-system -y
eval "$(opam env --switch=ci --set-switch)"
opam install -y ocamlfind lwt_ssl cohttp-lwt-unix
ocamlfind list 2>/dev/null | grep -E '^(cohttp-lwt-unix|lwt_ssl) '
