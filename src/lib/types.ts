/**
 * TypeScript definitions for Graphite2 WebAssembly text shaping engine
 *
 * Copyright (c) 2010, SIL International, All rights reserved
 * Copyright (c) 2025 Superstruct Ltd, New Zealand
 * Licensed under LGPL-2.1+
 */

export interface GraphiteOptions {
  /** Enable SIMD optimizations for text processing */
  simdOptimizations?: boolean
  /** Maximum memory in MB (default: 128MB) */
  maxMemoryMB?: number
  /** Enable segment caching for better performance */
  segmentCaching?: boolean
}

export interface VersionInfo {
  major: number
  minor: number
  bugfix: number
}

export interface FaceOptions {
  /** Face loading options flags */
  options?: number
  /** Segment cache size */
  segCacheMaxSize?: number
}

export interface FontOptions {
  /** Font size in design units */
  ppm?: number
  /** Dots per inch for rendering */
  dpi?: number
}

export interface TextShapingResult {
  /** Success status */
  success: boolean
  /** Number of glyphs produced */
  numGlyphs: number
  /** Glyph information */
  glyphs: GlyphInfo[]
  /** Total advance width */
  totalAdvanceX: number
  /** Total advance height */
  totalAdvanceY: number
}

export interface GlyphInfo {
  /** Glyph ID in the font */
  glyphId: number
  /** X position offset from origin */
  originX: number
  /** Y position offset from origin */
  originY: number
  /** X advance for next glyph */
  advanceX: number
  /** Y advance for next glyph */
  advanceY: number
  /** Unicode character code point */
  unicode?: number
  /** Break weight for line breaking */
  breakWeight?: number
}

export interface CharInfo {
  /** Unicode character code point */
  unicode: number
  /** Break weight for line breaking algorithms */
  breakWeight: number
}

export interface ShapingContext {
  /** Input text (UTF-8 or UTF-16) */
  text: string | Uint8Array | Uint16Array
  /** Language tag (e.g., "en", "ar", "hi") */
  language?: string
  /** Script tag (e.g., "latn", "arab", "deva") */
  script?: string
  /** Text direction: ltr, rtl, auto */
  direction?: "ltr" | "rtl" | "auto"
  /** Feature settings for advanced typography */
  features?: Record<string, number>
  /** Bidirectional algorithm override */
  bidiLevel?: number
}

export interface BreakWeights {
  /** No break opportunity */
  breakNone: 0
  /** Break after whitespace */
  breakWhitespace: 10
  /** Break after word */
  breakWord: 15
  /** Break within word */
  breakIntra: 20
  /** Break between letters */
  breakLetter: 30
  /** Hard break/clip */
  breakClip: 40
  /** Negative weights for break before */
  breakBeforeWhitespace: -10
  breakBeforeWord: -15
  breakBeforeIntra: -20
  breakBeforeLetter: -30
  breakBeforeClip: -40
}

export interface TextMetrics {
  /** Total text width */
  width: number
  /** Total text height */
  height: number
  /** Ascent above baseline */
  ascent: number
  /** Descent below baseline */
  descent: number
  /** Line spacing */
  leading: number
  /** Advance width */
  advanceWidth: number
  /** Advance height */
  advanceHeight: number
}

// Low-level WASM interface types
export interface GraphiteWASMModule {
  // Memory management
  _malloc(size: number): number
  _free(ptr: number): void

  // Utility functions
  cwrap(name: string, returnType: string, argTypes: string[]): Function
  ccall(name: string, returnType: string, argTypes: string[], args: any[]): any
  UTF8ToString(ptr: number): string
  HEAPU8: Uint8Array
  HEAPU16: Uint16Array
  HEAPU32: Uint32Array

  // Core Graphite2 functions
  _gr_engine_version(major: number, minor: number, bugfix: number): void
  _gr_make_face_with_ops(data: number, size: number, options: number): number
  _gr_face_destroy(face: number): void
  _gr_make_font(ppm: number, face: number): number
  _gr_font_destroy(font: number): void
  _gr_make_seg(font: number, face: number, script: number, feats: number, enc: number, text: number, nChars: number, dir: number): number
  _gr_seg_destroy(seg: number): void
  _gr_seg_n_slots(seg: number): number
  _gr_seg_first_slot(seg: number): number
  _gr_slot_next_in_segment(slot: number): number
  _gr_slot_gid(slot: number): number
  _gr_slot_origin_X(slot: number): number
  _gr_slot_origin_Y(slot: number): number
  _gr_slot_advance_X(slot: number): number
  _gr_slot_advance_Y(slot: number): number
  _gr_cinfo_unicode_char(cinfo: number): number
  _gr_cinfo_break_weight(cinfo: number): number
}

// Export constants
export const BREAK_WEIGHTS: BreakWeights = {
  breakNone: 0,
  breakWhitespace: 10,
  breakWord: 15,
  breakIntra: 20,
  breakLetter: 30,
  breakClip: 40,
  breakBeforeWhitespace: -10,
  breakBeforeWord: -15,
  breakBeforeIntra: -20,
  breakBeforeLetter: -30,
  breakBeforeClip: -40
}

// Face loading options
export const FACE_OPTIONS = {
  /** Standard face loading */
  DEFAULT: 0,
  /** Preload glyph data */
  PRELOAD_GLYPHS: 1,
  /** Cache segments */
  SEGMENT_CACHE: 2
} as const

// Text direction constants
export const DIRECTION = {
  AUTO: 0,
  LTR: 1,
  RTL: 2
} as const