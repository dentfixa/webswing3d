#!/bin/sh
# src/ -> site/ (vendor/ already in site/)
cd /workspace/webswing3d
mkdir -p site/js
cp src/index.html site/index.html
cp src/js/*.js site/js/
echo built
