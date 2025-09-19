/*
 * SIMD optimizations for Graphite2 text shaping operations
 *
 * Copyright (c) 2010, SIL International, All rights reserved
 * Copyright (c) 2025 Superstruct Ltd, New Zealand
 * Licensed under LGPL-2.1+
 */

#include <wasm_simd128.h>
#include <emscripten.h>
#include <stdbool.h>
#include <string.h>
#include <stdint.h>

// SIMD feature detection
EMSCRIPTEN_KEEPALIVE
bool graphite_simd_available() {
#ifdef __wasm_simd128__
    return true;
#else
    return false;
#endif
}

// SIMD-optimized Unicode character classification for text shaping
EMSCRIPTEN_KEEPALIVE
void classify_unicode_chars_simd(const uint16_t* chars, uint8_t* classes, size_t len) {
    // Character class constants
    v128_t space_vec = wasm_i16x8_splat(0x0020);        // Space
    v128_t tab_vec = wasm_i16x8_splat(0x0009);          // Tab
    v128_t newline_vec = wasm_i16x8_splat(0x000A);      // Newline
    v128_t arabic_start = wasm_i16x8_splat(0x0600);     // Arabic block start
    v128_t arabic_end = wasm_i16x8_splat(0x06FF);       // Arabic block end
    v128_t latin_start = wasm_i16x8_splat(0x0041);      // Latin A
    v128_t latin_end = wasm_i16x8_splat(0x007A);        // Latin z

    size_t i = 0;
    for (; i + 7 < len; i += 8) {
        v128_t chars_vec = wasm_v128_load(&chars[i]);

        // Classify whitespace
        v128_t is_space = wasm_i16x8_eq(chars_vec, space_vec);
        v128_t is_tab = wasm_i16x8_eq(chars_vec, tab_vec);
        v128_t is_newline = wasm_i16x8_eq(chars_vec, newline_vec);
        v128_t is_whitespace = wasm_v128_or(is_space, wasm_v128_or(is_tab, is_newline));

        // Classify Arabic
        v128_t ge_arabic_start = wasm_i16x8_ge(chars_vec, arabic_start);
        v128_t le_arabic_end = wasm_i16x8_le(chars_vec, arabic_end);
        v128_t is_arabic = wasm_v128_and(ge_arabic_start, le_arabic_end);

        // Classify Latin
        v128_t ge_latin_start = wasm_i16x8_ge(chars_vec, latin_start);
        v128_t le_latin_end = wasm_i16x8_le(chars_vec, latin_end);
        v128_t is_latin = wasm_v128_and(ge_latin_start, le_latin_end);

        // Combine classifications
        v128_t class_mask = wasm_v128_or(
            wasm_v128_and(is_whitespace, wasm_i16x8_splat(1)),
            wasm_v128_or(
                wasm_v128_and(is_arabic, wasm_i16x8_splat(2)),
                wasm_v128_and(is_latin, wasm_i16x8_splat(3))
            )
        );

        // Extract and store results (narrow to 8-bit)
        v128_t class_bytes = wasm_u8x16_narrow_i16x8(class_mask, class_mask);
        uint8_t results[16];
        wasm_v128_store(results, class_bytes);

        for (int j = 0; j < 8; j++) {
            classes[i + j] = results[j * 2]; // Take every other byte
        }
    }

    // Scalar fallback for remainder
    for (; i < len; i++) {
        uint16_t ch = chars[i];
        if (ch == 0x0020 || ch == 0x0009 || ch == 0x000A) {
            classes[i] = 1; // Whitespace
        } else if (ch >= 0x0600 && ch <= 0x06FF) {
            classes[i] = 2; // Arabic
        } else if ((ch >= 0x0041 && ch <= 0x005A) || (ch >= 0x0061 && ch <= 0x007A)) {
            classes[i] = 3; // Latin
        } else {
            classes[i] = 0; // Other
        }
    }
}

// SIMD-optimized break weight calculation for line breaking
EMSCRIPTEN_KEEPALIVE
void calculate_break_weights_simd(const uint16_t* chars, int16_t* weights, size_t len) {
    // Break weight constants
    v128_t space_weight = wasm_i16x8_splat(10);         // Break after space
    v128_t hyphen_weight = wasm_i16x8_splat(15);        // Break after hyphen
    v128_t letter_weight = wasm_i16x8_splat(30);        // Break after letter
    v128_t none_weight = wasm_i16x8_splat(0);           // No break

    // Character constants
    v128_t space_char = wasm_i16x8_splat(0x0020);       // Space
    v128_t hyphen_char = wasm_i16x8_splat(0x002D);      // Hyphen
    v128_t en_dash_char = wasm_i16x8_splat(0x2013);     // En dash
    v128_t em_dash_char = wasm_i16x8_splat(0x2014);     // Em dash

    size_t i = 0;
    for (; i + 7 < len; i += 8) {
        v128_t chars_vec = wasm_v128_load(&chars[i]);

        // Identify character types
        v128_t is_space = wasm_i16x8_eq(chars_vec, space_char);
        v128_t is_hyphen = wasm_i16x8_eq(chars_vec, hyphen_char);
        v128_t is_en_dash = wasm_i16x8_eq(chars_vec, en_dash_char);
        v128_t is_em_dash = wasm_i16x8_eq(chars_vec, em_dash_char);

        v128_t is_break_char = wasm_v128_or(
            is_space,
            wasm_v128_or(is_hyphen, wasm_v128_or(is_en_dash, is_em_dash))
        );

        // Calculate break weights
        v128_t weight = wasm_v128_bitselect(
            wasm_v128_bitselect(space_weight, hyphen_weight, wasm_v128_or(is_hyphen, wasm_v128_or(is_en_dash, is_em_dash))),
            letter_weight,
            is_break_char
        );

        wasm_v128_store(&weights[i], weight);
    }

    // Scalar fallback
    for (; i < len; i++) {
        uint16_t ch = chars[i];
        if (ch == 0x0020) {
            weights[i] = 10; // Space
        } else if (ch == 0x002D || ch == 0x2013 || ch == 0x2014) {
            weights[i] = 15; // Hyphen/dash
        } else {
            weights[i] = 30; // Letter
        }
    }
}

// SIMD-optimized glyph position calculation
EMSCRIPTEN_KEEPALIVE
void calculate_glyph_positions_simd(
    const float* advances_x,
    const float* advances_y,
    float* positions_x,
    float* positions_y,
    size_t num_glyphs
) {
    v128_t cumulative_x = wasm_f32x4_splat(0.0f);
    v128_t cumulative_y = wasm_f32x4_splat(0.0f);

    size_t i = 0;
    for (; i + 3 < num_glyphs; i += 4) {
        // Load advance values
        v128_t advances_x_vec = wasm_v128_load(&advances_x[i]);
        v128_t advances_y_vec = wasm_v128_load(&advances_y[i]);

        // Store current cumulative positions
        wasm_v128_store(&positions_x[i], cumulative_x);
        wasm_v128_store(&positions_y[i], cumulative_y);

        // Calculate prefix sums for this chunk
        v128_t temp_x = advances_x_vec;
        v128_t temp_y = advances_y_vec;

        // Add adjacent pairs
        temp_x = wasm_f32x4_add(temp_x, wasm_i32x4_shuffle(temp_x, temp_x, 0, 0, 1, 2));
        temp_y = wasm_f32x4_add(temp_y, wasm_i32x4_shuffle(temp_y, temp_y, 0, 0, 1, 2));

        // Add pairs of pairs
        temp_x = wasm_f32x4_add(temp_x, wasm_i32x4_shuffle(temp_x, temp_x, 0, 0, 0, 1));
        temp_y = wasm_f32x4_add(temp_y, wasm_i32x4_shuffle(temp_y, temp_y, 0, 0, 0, 1));

        // Update cumulative totals
        cumulative_x = wasm_f32x4_add(cumulative_x, temp_x);
        cumulative_y = wasm_f32x4_add(cumulative_y, temp_y);
    }

    // Scalar fallback for remainder
    float cum_x = wasm_f32x4_extract_lane(cumulative_x, 3);
    float cum_y = wasm_f32x4_extract_lane(cumulative_y, 3);

    for (; i < num_glyphs; i++) {
        positions_x[i] = cum_x;
        positions_y[i] = cum_y;
        cum_x += advances_x[i];
        cum_y += advances_y[i];
    }
}

// SIMD-optimized UTF-16 to UTF-8 conversion for text processing
EMSCRIPTEN_KEEPALIVE
size_t utf16_to_utf8_simd(const uint16_t* utf16, size_t utf16_len, uint8_t* utf8, size_t utf8_max) {
    size_t utf8_pos = 0;
    size_t utf16_pos = 0;

    // Process 8 UTF-16 characters at a time
    while (utf16_pos + 7 < utf16_len && utf8_pos + 24 < utf8_max) {
        v128_t chars = wasm_v128_load(&utf16[utf16_pos]);

        // Check if all characters are ASCII (< 0x80)
        v128_t ascii_mask = wasm_i16x8_lt(chars, wasm_i16x8_splat(0x80));
        int32_t all_ascii = wasm_i16x8_all_true(ascii_mask);

        if (all_ascii) {
            // Fast path: all ASCII, just narrow to bytes
            v128_t utf8_bytes = wasm_u8x16_narrow_i16x8(chars, chars);
            uint8_t results[16];
            wasm_v128_store(results, utf8_bytes);

            for (int i = 0; i < 8; i++) {
                utf8[utf8_pos++] = results[i * 2];
            }
            utf16_pos += 8;
        } else {
            // Fallback to scalar for non-ASCII
            break;
        }
    }

    // Scalar conversion for remainder and non-ASCII characters
    while (utf16_pos < utf16_len && utf8_pos < utf8_max) {
        uint16_t ch = utf16[utf16_pos++];

        if (ch < 0x80) {
            utf8[utf8_pos++] = (uint8_t)ch;
        } else if (ch < 0x800) {
            if (utf8_pos + 1 >= utf8_max) break;
            utf8[utf8_pos++] = 0xC0 | (ch >> 6);
            utf8[utf8_pos++] = 0x80 | (ch & 0x3F);
        } else {
            if (utf8_pos + 2 >= utf8_max) break;
            utf8[utf8_pos++] = 0xE0 | (ch >> 12);
            utf8[utf8_pos++] = 0x80 | ((ch >> 6) & 0x3F);
            utf8[utf8_pos++] = 0x80 | (ch & 0x3F);
        }
    }

    return utf8_pos;
}

// SIMD-optimized text measurement
EMSCRIPTEN_KEEPALIVE
void measure_text_extents_simd(
    const float* glyph_advances_x,
    const float* glyph_advances_y,
    const float* glyph_offsets_x,
    const float* glyph_offsets_y,
    size_t num_glyphs,
    float* total_width,
    float* total_height,
    float* min_x,
    float* max_x,
    float* min_y,
    float* max_y
) {
    if (num_glyphs == 0) {
        *total_width = *total_height = 0.0f;
        *min_x = *max_x = *min_y = *max_y = 0.0f;
        return;
    }

    v128_t sum_x = wasm_f32x4_splat(0.0f);
    v128_t sum_y = wasm_f32x4_splat(0.0f);
    v128_t min_x_vec = wasm_f32x4_splat(1e6f);
    v128_t max_x_vec = wasm_f32x4_splat(-1e6f);
    v128_t min_y_vec = wasm_f32x4_splat(1e6f);
    v128_t max_y_vec = wasm_f32x4_splat(-1e6f);

    size_t i = 0;
    for (; i + 3 < num_glyphs; i += 4) {
        v128_t advances_x = wasm_v128_load(&glyph_advances_x[i]);
        v128_t advances_y = wasm_v128_load(&glyph_advances_y[i]);
        v128_t offsets_x = wasm_v128_load(&glyph_offsets_x[i]);
        v128_t offsets_y = wasm_v128_load(&glyph_offsets_y[i]);

        // Accumulate advances
        sum_x = wasm_f32x4_add(sum_x, advances_x);
        sum_y = wasm_f32x4_add(sum_y, advances_y);

        // Update extents
        min_x_vec = wasm_f32x4_pmin(min_x_vec, offsets_x);
        max_x_vec = wasm_f32x4_pmax(max_x_vec, wasm_f32x4_add(offsets_x, advances_x));
        min_y_vec = wasm_f32x4_pmin(min_y_vec, offsets_y);
        max_y_vec = wasm_f32x4_pmax(max_y_vec, wasm_f32x4_add(offsets_y, advances_y));
    }

    // Horizontal reduction of SIMD results
    float total_x = 0.0f, total_y = 0.0f;
    float extent_min_x = 1e6f, extent_max_x = -1e6f;
    float extent_min_y = 1e6f, extent_max_y = -1e6f;

    for (int j = 0; j < 4; j++) {
        total_x += wasm_f32x4_extract_lane(sum_x, j);
        total_y += wasm_f32x4_extract_lane(sum_y, j);
        extent_min_x = fminf(extent_min_x, wasm_f32x4_extract_lane(min_x_vec, j));
        extent_max_x = fmaxf(extent_max_x, wasm_f32x4_extract_lane(max_x_vec, j));
        extent_min_y = fminf(extent_min_y, wasm_f32x4_extract_lane(min_y_vec, j));
        extent_max_y = fmaxf(extent_max_y, wasm_f32x4_extract_lane(max_y_vec, j));
    }

    // Scalar remainder
    for (; i < num_glyphs; i++) {
        total_x += glyph_advances_x[i];
        total_y += glyph_advances_y[i];

        float x_pos = glyph_offsets_x[i];
        float y_pos = glyph_offsets_y[i];
        float x_end = x_pos + glyph_advances_x[i];
        float y_end = y_pos + glyph_advances_y[i];

        extent_min_x = fminf(extent_min_x, x_pos);
        extent_max_x = fmaxf(extent_max_x, x_end);
        extent_min_y = fminf(extent_min_y, y_pos);
        extent_max_y = fmaxf(extent_max_y, y_end);
    }

    *total_width = total_x;
    *total_height = total_y;
    *min_x = extent_min_x;
    *max_x = extent_max_x;
    *min_y = extent_min_y;
    *max_y = extent_max_y;
}