.PHONY: all icons check test serve clean

all: check test

icons:
	python3 scripts/make_icons.py

check:
	python3 scripts/check_site.py

test:
	node tests/core.test.js

serve:
	python3 -m http.server 8000 -d docs

clean:
	find . -name __pycache__ -type d -prune -exec rm -rf {} +
