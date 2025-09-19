#!/bin/bash
# build-dual.sh - Dual build system for graphite.wasm
#
# Copyright (c) 2010, SIL International, All rights reserved
# Copyright (c) 2025 Superstruct Ltd, New Zealand
# Licensed under LGPL-2.1+

set -euo pipefail

VARIANT="${1:-all}"
BUILD_DIR="${BUILD_DIR:-./build-dual}"
INSTALL_PREFIX="${INSTALL_PREFIX:-./install}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# Check prerequisites
check_prerequisites() {
    log_info "Checking build prerequisites..."

    if ! command -v emcc &> /dev/null; then
        log_error "Emscripten not found. Please install and activate EMSDK."
        exit 1
    fi

    if ! command -v emcmake &> /dev/null; then
        log_error "emcmake not found. Please activate Emscripten SDK."
        exit 1
    fi

    log_success "Prerequisites check completed"
}

# Build SIDE_MODULE (production)
build_side_module() {
    log_info "Building graphite-side.wasm for production..."
    mkdir -p "${BUILD_DIR}-side"
    cd "${BUILD_DIR}-side"

    # Configure with CMake for SIDE_MODULE
    emcmake cmake .. \
        -DCMAKE_BUILD_TYPE=Release \
        -DBUILD_SHARED_LIBS=OFF \
        -DGRAPHITE2_NTRACING=ON \
        -DGRAPHITE2_NFILEFACE=ON \
        -DBUILD_SIDE_MODULE=ON \
        -DCMAKE_C_FLAGS="-O3 -flto -msimd128 -fPIC" \
        -DCMAKE_CXX_FLAGS="-O3 -flto -msimd128 -fPIC" \
        -DCMAKE_EXE_LINKER_FLAGS="-sSIDE_MODULE=2 -sEXPORTED_FUNCTIONS=[
            '_gr_engine_version',
            '_gr_make_face_with_ops',
            '_gr_make_face_with_seg_cache_and_ops',
            '_gr_face_destroy',
            '_gr_make_font',
            '_gr_font_destroy',
            '_gr_str_to_segment',
            '_gr_seg_destroy',
            '_gr_seg_n_slots',
            '_gr_seg_first_slot',
            '_gr_slot_next_in_segment',
            '_gr_slot_gid',
            '_gr_slot_origin_X',
            '_gr_slot_origin_Y',
            '_gr_slot_advance_X',
            '_gr_slot_advance_Y',
            '_gr_cinfo_unicode_char',
            '_gr_cinfo_break_weight',
            '_malloc',
            '_free'
        ]"

    emmake make -j$(nproc)

    # Install artifacts
    mkdir -p "${INSTALL_PREFIX}/wasm"
    cp src/libgraphite2.a "${INSTALL_PREFIX}/wasm/graphite-side.wasm" 2>/dev/null || true
    find . -name "*.wasm" -exec cp {} "${INSTALL_PREFIX}/wasm/graphite-side.wasm" \;

    log_success "SIDE_MODULE: ${INSTALL_PREFIX}/wasm/graphite-side.wasm"
    cd ..
}

# Build MAIN_MODULE (testing/NPM)
build_main_module() {
    log_info "Building graphite-main.js for testing..."
    mkdir -p "${BUILD_DIR}-main"
    cd "${BUILD_DIR}-main"

    # Configure with CMake for MAIN_MODULE
    emcmake cmake .. \
        -DCMAKE_BUILD_TYPE=Release \
        -DBUILD_SHARED_LIBS=OFF \
        -DGRAPHITE2_NTRACING=ON \
        -DGRAPHITE2_NFILEFACE=ON \
        -DBUILD_MAIN_MODULE=ON \
        -DCMAKE_C_FLAGS="-O3 -flto -msimd128" \
        -DCMAKE_CXX_FLAGS="-O3 -flto -msimd128" \
        -DCMAKE_EXE_LINKER_FLAGS="-sMODULARIZE=1 \
            -sEXPORT_ES6=1 \
            -sEXPORT_NAME=GraphiteModule \
            -sEXPORTED_FUNCTIONS=[
                '_gr_engine_version',
                '_gr_make_face_with_ops',
                '_gr_make_face_with_seg_cache_and_ops',
                '_gr_face_destroy',
                '_gr_make_font',
                '_gr_font_destroy',
                '_gr_str_to_segment',
                '_gr_seg_destroy',
                '_gr_seg_n_slots',
                '_gr_seg_first_slot',
                '_gr_slot_next_in_segment',
                '_gr_slot_gid',
                '_gr_slot_origin_X',
                '_gr_slot_origin_Y',
                '_gr_slot_advance_X',
                '_gr_slot_advance_Y',
                '_gr_cinfo_unicode_char',
                '_gr_cinfo_break_weight',
                '_malloc',
                '_free'
            ] \
            -sEXPORTED_RUNTIME_METHODS=[cwrap,ccall,UTF8ToString,HEAPU8,HEAPU16,HEAPU32] \
            -sALLOW_MEMORY_GROWTH=1 \
            -sINITIAL_MEMORY=67108864 \
            -sMAXIMUM_MEMORY=536870912 \
            -sENVIRONMENT=web,webview,worker \
            -sNODEJS_CATCH_EXIT=0 \
            -sNODEJS_CATCH_REJECTION=0"

    emmake make -j$(nproc)

    # Install artifacts
    mkdir -p "${INSTALL_PREFIX}/wasm"

    # Find and copy the generated JS and WASM files
    find . -name "*.js" -exec cp {} "${INSTALL_PREFIX}/wasm/graphite-main.js" \; 2>/dev/null || true
    find . -name "*.wasm" -exec cp {} "${INSTALL_PREFIX}/wasm/graphite-main.wasm" \; 2>/dev/null || true

    log_success "MAIN_MODULE: ${INSTALL_PREFIX}/wasm/graphite-main.js"
    cd ..
}

# Add CMake configuration for WASM builds
setup_cmake_wasm() {
    log_info "Setting up CMake for WASM builds..."

    # Patch CMakeLists.txt to add WASM options
    if ! grep -q "BUILD_SIDE_MODULE" CMakeLists.txt; then
        cat >> CMakeLists.txt << 'EOF'

# WASM Build Options
option(BUILD_SIDE_MODULE "Build as SIDE_MODULE" OFF)
option(BUILD_MAIN_MODULE "Build as MAIN_MODULE" OFF)

# Configure for SIDE_MODULE
if(BUILD_SIDE_MODULE)
    set(CMAKE_C_FLAGS "${CMAKE_C_FLAGS} -fPIC -msimd128")
    set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} -fPIC -msimd128")
    set(CMAKE_EXE_LINKER_FLAGS "${CMAKE_EXE_LINKER_FLAGS} -sSIDE_MODULE=2")
    add_definitions(-DGRAPHITE2_SIDE_MODULE=1)
endif()

# Configure for MAIN_MODULE
if(BUILD_MAIN_MODULE)
    set(CMAKE_C_FLAGS "${CMAKE_C_FLAGS} -msimd128")
    set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} -msimd128")
    set(CMAKE_EXE_LINKER_FLAGS "${CMAKE_EXE_LINKER_FLAGS} -sMODULARIZE=1 -sEXPORT_ES6=1")
    add_definitions(-DGRAPHITE2_MAIN_MODULE=1)
endif()
EOF
    fi
}

case "$VARIANT" in
    side)
        check_prerequisites
        setup_cmake_wasm
        build_side_module
        ;;
    main)
        check_prerequisites
        setup_cmake_wasm
        build_main_module
        ;;
    all)
        check_prerequisites
        setup_cmake_wasm
        build_side_module && build_main_module
        ;;
    clean)
        log_info "Cleaning build artifacts..."
        rm -rf "${BUILD_DIR}"* "${INSTALL_PREFIX}"
        log_success "Clean completed"
        ;;
    *)
        log_error "Usage: $0 [side|main|all|clean]"
        exit 1
        ;;
esac