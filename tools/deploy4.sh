#!/bin/sh
# copy built site + sources + docs into deploy-repo (no assets_src, no rsync on the box)
set -e
cd /workspace/webswing3d; D=deploy-repo
rm -rf $D/assets $D/js $D/dbg $D/index.html $D/src $D/tools
cp -r site/assets $D/assets; cp -r site/js $D/js; cp -r site/dbg $D/dbg; cp site/index.html $D/index.html
[ -d $D/vendor ] || cp -r site/vendor $D/vendor
mkdir -p $D/src $D/tools/scen; for x in src/*; do [ "$x" = src/assets ] || cp -r $x $D/src/; done
cp tools/*.mjs tools/*.py tools/*.sh $D/tools/ 2>/dev/null || true; cp tools/scen/*.json $D/tools/scen/
cp CREDITS.md README.md NOTES_v4.md $D/
mkdir -p $D/shots/v4; cp shots/v4/* $D/shots/v4/ 2>/dev/null || true
find $D/assets -name '*.glb' | wc -l; du -sh $D --exclude=.git
