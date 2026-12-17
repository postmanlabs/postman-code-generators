#!/bin/bash
set -ev; # stop on error

echo "Installing dependencies required for tests in codegens/kotlin-okhttp"
pushd ./codegens/kotlin-okhttp &>/dev/null;
  echo "JAVA_HOME=$JAVA_HOME_17_X64" >> "$GITHUB_ENV"
  echo "$JAVA_HOME_17_X64/bin" >> "$GITHUB_PATH"
  sudo snap install --classic kotlin
  unzip test/unit/fixtures/dependencies.zip
popd &>/dev/null;
