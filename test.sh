#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
dotnet run --project tests/Luduran.PlayFloor.Tests.csproj -c Release
node tests-web/test.js
