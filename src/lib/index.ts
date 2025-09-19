/**
 * WebAssembly port of Graphite2 text shaping engine
 *
 * Copyright (c) 2010, SIL International, All rights reserved
 * Copyright (c) 2025 Superstruct Ltd, New Zealand
 * Licensed under LGPL-2.1+
 */

import {
  type GraphiteOptions,
  type VersionInfo,
  type FaceOptions,
  type FontOptions,
  type TextShapingResult,
  type GlyphInfo,
  type CharInfo,
  type ShapingContext,
  type TextMetrics,
  type GraphiteWASMModule,
  BREAK_WEIGHTS,
  FACE_OPTIONS,
  DIRECTION
} from './types.ts'

export class GraphiteFace {
  private facePtr: number = 0
  private module: GraphiteWASMModule

  constructor(module: GraphiteWASMModule, facePtr: number) {
    this.module = module
    this.facePtr = facePtr
  }

  destroy(): void {
    if (this.facePtr !== 0) {
      this.module._gr_face_destroy(this.facePtr)
      this.facePtr = 0
    }
  }

  get isValid(): boolean {
    return this.facePtr !== 0
  }

  get handle(): number {
    return this.facePtr
  }
}

export class GraphiteFont {
  private fontPtr: number = 0
  private module: GraphiteWASMModule

  constructor(module: GraphiteWASMModule, fontPtr: number) {
    this.module = module
    this.fontPtr = fontPtr
  }

  destroy(): void {
    if (this.fontPtr !== 0) {
      this.module._gr_font_destroy(this.fontPtr)
      this.fontPtr = 0
    }
  }

  get isValid(): boolean {
    return this.fontPtr !== 0
  }

  get handle(): number {
    return this.fontPtr
  }
}

export default class Graphite {
  private module: GraphiteWASMModule | null = null
  private initialized = false

  constructor(private options: GraphiteOptions = {}) {
    this.options = {
      simdOptimizations: true,
      maxMemoryMB: 128,
      segmentCaching: true,
      ...options
    }
  }

  /**
   * Initialize the Graphite2 WASM module
   */
  async initialize(): Promise<void> {
    if (this.initialized) return

    try {
      const moduleFactory = await this.loadModuleFactory()
      const wasmBinary = await this.loadWasmBinary()

      this.module = await moduleFactory(wasmBinary ? { wasmBinary } : {})
      this.initialized = true
    } catch (error) {
      throw new Error(`Failed to initialize Graphite: ${error}`)
    }
  }

  /**
   * Get Graphite2 engine version
   */
  getVersion(): VersionInfo {
    this.checkInitialized()

    const majorPtr = this.module!._malloc(4)
    const minorPtr = this.module!._malloc(4)
    const bugfixPtr = this.module!._malloc(4)

    try {
      this.module!._gr_engine_version(majorPtr, minorPtr, bugfixPtr)

      return {
        major: this.module!.HEAPU32[majorPtr >> 2],
        minor: this.module!.HEAPU32[minorPtr >> 2],
        bugfix: this.module!.HEAPU32[bugfixPtr >> 2]
      }
    } finally {
      this.module!._free(majorPtr)
      this.module!._free(minorPtr)
      this.module!._free(bugfixPtr)
    }
  }

  /**
   * Create a font face from font data
   */
  createFace(fontData: Uint8Array, options: FaceOptions = {}): GraphiteFace {
    this.checkInitialized()

    const dataPtr = this.module!._malloc(fontData.length)
    this.module!.HEAPU8.set(fontData, dataPtr)

    try {
      const facePtr = this.module!._gr_make_face_with_ops(
        dataPtr,
        fontData.length,
        options.options || FACE_OPTIONS.DEFAULT
      )

      if (facePtr === 0) {
        throw new Error('Failed to create font face - invalid font data')
      }

      return new GraphiteFace(this.module!, facePtr)
    } finally {
      this.module!._free(dataPtr)
    }
  }

  /**
   * Create a font from a face with specific size
   */
  createFont(face: GraphiteFace, ppm: number = 12, dpi: number = 72): GraphiteFont {
    this.checkInitialized()

    if (!face.isValid) {
      throw new Error('Invalid face handle - cannot create font')
    }

    const fontPtr = this.module!._gr_make_font(ppm, face.handle)

    if (fontPtr === 0) {
      throw new Error('Failed to create font')
    }

    return new GraphiteFont(this.module!, fontPtr)
  }

  /**
   * Shape text using Graphite2 engine
   */
  async shapeText(
    face: GraphiteFace,
    font: GraphiteFont,
    context: ShapingContext
  ): Promise<TextShapingResult> {
    this.checkInitialized()

    if (!face.isValid || !font.isValid) {
      throw new Error('Invalid face or font handle')
    }

    // Convert text to UTF-16 for consistent handling
    const textArray = this.textToUTF16Array(context.text)
    const textPtr = this.module!._malloc(textArray.length * 2)
    this.module!.HEAPU16.set(textArray, textPtr >> 1)

    try {
      // Create segment
      const segPtr = this.module!._gr_make_seg(
        font.handle,
        face.handle,
        0, // script (0 = unknown)
        0, // feats (NULL for default features)
        1, // enc (1 = UTF-16)
        textPtr,
        textArray.length,
        this.getDirectionFlag(context.direction)
      )

      if (segPtr === 0) {
        return {
          success: false,
          numGlyphs: 0,
          glyphs: [],
          totalAdvanceX: 0,
          totalAdvanceY: 0
        }
      }

      try {
        return this.extractShapingResult(segPtr)
      } finally {
        this.module!._gr_seg_destroy(segPtr)
      }
    } finally {
      this.module!._free(textPtr)
    }
  }

  /**
   * Get character information for line breaking
   */
  getCharInfo(text: string, index: number): CharInfo {
    this.checkInitialized()

    const codePoint = text.codePointAt(index)
    if (codePoint === undefined) {
      throw new Error('Invalid character index')
    }

    // For basic implementation, return simple break weights
    // In real implementation, this would use gr_cinfo_* functions
    return {
      unicode: codePoint,
      breakWeight: this.getSimpleBreakWeight(codePoint)
    }
  }

  /**
   * Measure text metrics
   */
  measureText(
    face: GraphiteFace,
    font: GraphiteFont,
    context: ShapingContext
  ): Promise<TextMetrics> {
    return this.shapeText(face, font, context).then(result => ({
      width: result.totalAdvanceX,
      height: result.totalAdvanceY,
      ascent: 0, // Would need font metrics
      descent: 0,
      leading: 0,
      advanceWidth: result.totalAdvanceX,
      advanceHeight: result.totalAdvanceY
    }))
  }

  /**
   * Check if SIMD optimizations are available
   */
  get simdAvailable(): boolean {
    try {
      // Test SIMD validation with minimal WASM module
      const simdTest = new Uint8Array([
        0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
        0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b, 0x03,
        0x02, 0x01, 0x00, 0x0a, 0x0a, 0x01, 0x08, 0x00,
        0x41, 0x00, 0xfd, 0x0f, 0xfd, 0x62, 0x0b
      ])
      return WebAssembly.validate(simdTest)
    } catch {
      return false
    }
  }

  isInitialized(): boolean {
    return this.initialized
  }

  cleanup(): void {
    if (this.module) {
      this.module = null
      this.initialized = false
    }
  }

  // Private helper methods

  private checkInitialized(): void {
    if (!this.initialized || !this.module) {
      throw new Error('Graphite not initialized - call initialize() first')
    }
  }

  private async loadWasmBinary(): Promise<ArrayBuffer | undefined> {
    if (typeof globalThis.Deno !== 'undefined') {
      try {
        const wasmPath = new URL('../../install/wasm/graphite-main.wasm', import.meta.url).pathname
        const wasmBuffer = await Deno.readFile(wasmPath)
        return wasmBuffer.buffer
      } catch (error) {
        console.warn('Failed to load local WASM binary:', error)
        return undefined
      }
    }

    // Web/CDN runtime
    const cdnUrls = [
      'https://wasm.discere.cloud/graphite/latest/main/',
      'https://cdn.jsdelivr.net/npm/@discere-os/graphite.wasm/dist/'
    ]

    for (const url of cdnUrls) {
      try {
        const response = await fetch(`${url}graphite-main.wasm`)
        if (response.ok) {
          return await response.arrayBuffer()
        }
      } catch { continue }
    }

    return undefined
  }

  private async loadModuleFactory(): Promise<Function> {
    if (typeof globalThis.Deno !== 'undefined') {
      const moduleFactory = (await import('../../install/wasm/graphite-main.js')).default
      return moduleFactory
    }

    // Web/CDN runtime
    const cdnUrls = [
      'https://wasm.discere.cloud/graphite/latest/main/',
      'https://cdn.jsdelivr.net/npm/@discere-os/graphite.wasm/dist/'
    ]

    for (const url of cdnUrls) {
      try {
        const moduleFactory = (await import(`${url}graphite-main.js`)).default
        return moduleFactory
      } catch { continue }
    }

    throw new Error('Failed to load module factory from any source')
  }

  private textToUTF16Array(text: string | Uint8Array | Uint16Array): Uint16Array {
    if (typeof text === 'string') {
      const array = new Uint16Array(text.length)
      for (let i = 0; i < text.length; i++) {
        array[i] = text.charCodeAt(i)
      }
      return array
    } else if (text instanceof Uint8Array) {
      // Convert UTF-8 to UTF-16
      const decoder = new TextDecoder('utf-8')
      const str = decoder.decode(text)
      return this.textToUTF16Array(str)
    } else {
      return text
    }
  }

  private getDirectionFlag(direction?: "ltr" | "rtl" | "auto"): number {
    switch (direction) {
      case "ltr": return DIRECTION.LTR
      case "rtl": return DIRECTION.RTL
      default: return DIRECTION.AUTO
    }
  }

  private extractShapingResult(segPtr: number): TextShapingResult {
    const numSlots = this.module!._gr_seg_n_slots(segPtr)
    const glyphs: GlyphInfo[] = []

    let slotPtr = this.module!._gr_seg_first_slot(segPtr)
    let totalAdvanceX = 0
    let totalAdvanceY = 0

    for (let i = 0; i < numSlots && slotPtr !== 0; i++) {
      const glyphId = this.module!._gr_slot_gid(slotPtr)
      const originX = this.module!._gr_slot_origin_X(slotPtr)
      const originY = this.module!._gr_slot_origin_Y(slotPtr)
      const advanceX = this.module!._gr_slot_advance_X(slotPtr)
      const advanceY = this.module!._gr_slot_advance_Y(slotPtr)

      glyphs.push({
        glyphId,
        originX,
        originY,
        advanceX,
        advanceY
      })

      totalAdvanceX += advanceX
      totalAdvanceY += advanceY

      slotPtr = this.module!._gr_slot_next_in_segment(slotPtr)
    }

    return {
      success: true,
      numGlyphs: numSlots,
      glyphs,
      totalAdvanceX,
      totalAdvanceY
    }
  }

  private getSimpleBreakWeight(codePoint: number): number {
    if (codePoint === 0x0020) return BREAK_WEIGHTS.breakWhitespace // Space
    if (codePoint === 0x00A0) return BREAK_WEIGHTS.breakNone // Non-breaking space
    if (codePoint === 0x2010 || codePoint === 0x002D) return BREAK_WEIGHTS.breakWord // Hyphen
    return BREAK_WEIGHTS.breakLetter
  }
}

// Export types and constants
export * from './types.ts'
export { BREAK_WEIGHTS, FACE_OPTIONS, DIRECTION }