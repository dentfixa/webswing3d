#!/bin/sh
# copy sources into the static site folder (vendor/ lives only in site/)
cd /workspace/webswing3d && rm -rf site/js site/assets site/dbg && cp -r src/js site/js && cp -r src/dbg site/dbg && cp -r src/assets site/assets && cp src/index.html site/index.html && echo built
