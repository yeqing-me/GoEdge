#!/usr/bin/env bash

function build() {
	ROOT=$(dirname "$0")
	NAME="edge-api"
	DIST=$ROOT/"../dist/${NAME}"
	OS=${1}
	ARCH=${2}
	TAG=${3}
	NODE_ARCHITECTS=("amd64" "arm64")

	if [ -z "$OS" ]; then
		echo "usage: build.sh OS ARCH"
		exit
	fi
	if [ -z "$ARCH" ]; then
		echo "usage: build.sh OS ARCH"
		exit
	fi
	if [ -z "$TAG" ]; then
		TAG="community"
	fi

	VERSION=$(lookup-version "$ROOT"/../internal/const/const.go)
	ZIP="${NAME}-${OS}-${ARCH}-v${VERSION}.zip"

	# build edge-node
	NodeVersion=$(lookup-version "$ROOT""/../../Node/internal/const/const.go")
	echo "building edge-node v${NodeVersion} ..."
	EDGE_NODE_BUILD_SCRIPT=$ROOT"/../../Node/build/build.sh"
	if [ ! -f "$EDGE_NODE_BUILD_SCRIPT" ]; then
		echo "unable to find edge-node build script 'Node/build/build.sh'"
		exit
	fi
	cd "$ROOT""/../../Node/build" || exit
	echo "=============================="
	for arch in "${NODE_ARCHITECTS[@]}"; do
		if [ ! -f "$ROOT""/../../Node/dist/edge-node-linux-${arch}-v${NodeVersion}.zip" ]; then
			./build.sh linux "$arch" $TAG
		else
			echo "use built node linux/$arch/v${NodeVersion}"
		fi
	done
	echo "=============================="
	cd - || exit

	rm -f "$ROOT"/deploy/*.zip
	for arch in "${NODE_ARCHITECTS[@]}"; do
		cp "$ROOT""/../../Node/dist/edge-node-linux-${arch}-v${NodeVersion}.zip" "$ROOT"/deploy/edge-node-linux-"${arch}"-v"${NodeVersion}".zip
	done

	# build edge-dns
	if [ "$TAG" = "plus" ]; then
		DNS_ROOT=$ROOT"/../../dns"
		if [ -d "$DNS_ROOT"  ]; then
			DNSNodeVersion=$(lookup-version "$ROOT""/../../dns/internal/const/const.go")
			echo "building edge-dns ${DNSNodeVersion} ..."
			EDGE_DNS_NODE_BUILD_SCRIPT=$ROOT"/../../dns/build/build.sh"
			if [ ! -f "$EDGE_DNS_NODE_BUILD_SCRIPT" ]; then
				echo "unable to find edge-dns build script 'dns/build/build.sh'"
				exit
			fi
			cd "$ROOT""/../../dns/build" || exit
			echo "=============================="
			architects=("amd64" "arm64")
			for arch in "${architects[@]}"; do
				./build.sh linux "$arch" $TAG
			done
			echo "=============================="
			cd - || exit

			for arch in "${architects[@]}"; do
				cp "$ROOT""/../../dns/dist/edge-dns-linux-${arch}-v${DNSNodeVersion}.zip" "$ROOT"/deploy/edge-dns-linux-"${arch}"-v"${DNSNodeVersion}".zip
			done
		fi
	fi

	# build sql
	# if [ $TAG = "plus" ]; then
	# 	echo "building sql ..."
	# 	"${ROOT}"/sql.sh
	# fi

	# copy files
	echo "copying ..."
	if [ ! -d "$DIST" ]; then
		mkdir "$DIST"
		mkdir "$DIST"/bin
		mkdir "$DIST"/configs
		mkdir "$DIST"/logs
		mkdir "$DIST"/data
	fi
	cp "$ROOT"/configs/api.template.yaml "$DIST"/configs/
	cp "$ROOT"/configs/db.template.yaml "$DIST"/configs/
	cp -R "$ROOT"/deploy "$DIST/"
	rm -f "$DIST"/deploy/.gitignore

	# building edge installer
	echo "building node installer ..."
	architects=("amd64" "arm64")
	for arch in "${architects[@]}"; do
		# TODO support arm, mips ...
		env GOOS=linux GOARCH="${arch}" CGO_ENABLED=0 go build -trimpath -tags $TAG --ldflags="-s -w" -o "$ROOT"/installers/edge-installer-helper-linux-"${arch}" "$ROOT"/../cmd/installer-helper/main.go
	done

	# building edge dns installer
	if [ $TAG = "plus" ]; then
		echo "building dns node installer ..."
		architects=("amd64" "arm64")
		for arch in "${architects[@]}"; do
			# TODO support arm, mips ...
			env GOOS=linux GOARCH="${arch}" CGO_ENABLED=0 go build -trimpath -tags $TAG --ldflags="-s -w" -o "$ROOT"/installers/edge-installer-dns-helper-linux-"${arch}" "$ROOT"/../cmd/installer-dns-helper/main.go
		done
	fi

	cp -R "$ROOT"/installers "$DIST"/

	# build & embed web frontend
	WEB_ROOT=$ROOT"/../../web"
	FRONTEND_EMBED_DIR=$ROOT"/../internal/web/frontend/dist"
	if [ -d "$WEB_ROOT" ]; then
		echo "building web frontend ..."
		if [ ! -f "$WEB_ROOT/dist/index.html" ]; then
			if command -v pnpm >/dev/null 2>&1; then
				cd "$WEB_ROOT" || exit
				if [ ! -d "node_modules" ]; then
					pnpm install --frozen-lockfile || exit
				fi
				pnpm build || exit
				cd - || exit
			else
				echo "pnpm not found and web/dist is missing; cannot embed frontend" >&2
				exit 1
			fi
		fi
		rm -rf "$FRONTEND_EMBED_DIR"
		mkdir -p "$FRONTEND_EMBED_DIR"
		cp -R "$WEB_ROOT"/dist/. "$FRONTEND_EMBED_DIR"/
	fi

	CC_PATH=""
	CXX_PATH=""
	if [[ "${OS}" == "linux" ]]; then
		if [ "${ARCH}" == "amd64" ]; then
			CC_PATH=$(command -v x86_64-linux-musl-gcc || command -v x86_64-linux-gnu-gcc || command -v gcc)
			CXX_PATH=$(command -v x86_64-linux-musl-g++ || command -v x86_64-linux-gnu-g++ || command -v g++)
		fi
		if [ "${ARCH}" == "arm64" ]; then
			CC_PATH=$(command -v aarch64-linux-musl-gcc || command -v aarch64-linux-gnu-gcc)
			CXX_PATH=$(command -v aarch64-linux-musl-g++ || command -v aarch64-linux-gnu-g++)
		fi
	fi
	# building api node
	if [ -n "$CC_PATH" ]; then
		env CC=$CC_PATH CXX=$CXX_PATH CGO_ENABLED=1 GOOS="$OS" GOARCH="$ARCH" go build -trimpath -tags $TAG --ldflags="-linkmode external -extldflags -static -s -w" -o "$DIST/bin/$NAME" "$ROOT"/../cmd/edge-api/main.go
	else
		env GOOS="$OS" GOARCH="$ARCH" go build -trimpath -tags $TAG --ldflags="-s -w" -o "$DIST/bin/$NAME" "$ROOT"/../cmd/edge-api/main.go
	fi

	if [ ! -f "${DIST}/bin/${NAME}" ]; then
		echo "build failed!"
		exit
	fi

	# delete hidden files
	find "$DIST" -name ".DS_Store" -delete
	find "$DIST" -name ".gitignore" -delete

	echo "zip files"
	cd "${DIST}/../" || exit
	if [ -f "${ZIP}" ]; then
		rm -f "${ZIP}"
	fi
	zip -r -X -q "${ZIP}" ${NAME}/
	rm -rf ${NAME}
	cd - || exit

	echo "[done]"
}

function lookup-version() {
	FILE=$1
	VERSION_DATA=$(cat "$FILE")
	re="Version[ ]+=[ ]+\"([0-9.]+)\""
	if [[ $VERSION_DATA =~ $re ]]; then
		VERSION=${BASH_REMATCH[1]}
		echo "$VERSION"
	else
		echo "could not match version"
		exit
	fi
}

build "$1" "$2" "$3"
