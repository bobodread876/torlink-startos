ARCHES := x86 arm
JS_BUNDLE := node tools/controller/bundle.cjs
# overrides to s9pk.mk must precede the include statement
include node_modules/@start9labs/start-sdk/s9pk.mk

.PHONY: prepare-torlink
ingredients: prepare-torlink
prepare-torlink:
	python3 -I -B tools/stage.py

javascript/index.js: tools/controller/bundle.cjs tools/controller/package.json
