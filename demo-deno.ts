#!/usr/bin/env -S deno run --allow-read --allow-write

/**
 * Comprehensive demo of Graphite2 WebAssembly text shaping engine
 *
 * Copyright (c) 2010, SIL International, All rights reserved
 * Copyright (c) 2025 Superstruct Ltd, New Zealand
 * Licensed under LGPL-2.1+
 */

import Graphite, { GraphiteFace, GraphiteFont } from "./src/lib/index.ts"

// Sample font data (minimal OpenType header for demo purposes)
const createMinimalFont = (): Uint8Array => {
  // This is a minimal OpenType font structure for demo
  // In real usage, you'd load actual font files
  const fontData = new Uint8Array(1024)

  // OpenType magic number
  fontData[0] = 0x4F // 'O'
  fontData[1] = 0x54 // 'T'
  fontData[2] = 0x54 // 'T'
  fontData[3] = 0x4F // 'O'

  // Add minimal required tables for Graphite
  // (In real implementation, this would be a proper font file)

  return fontData
}

async function demonstrateGraphiteBasics() {
  console.log("🔤 Graphite2 WebAssembly Text Shaping Engine Demo")
  console.log("=" + "=".repeat(60))

  const graphite = new Graphite({
    simdOptimizations: true,
    maxMemoryMB: 128,
    segmentCaching: true
  })

  try {
    console.log("🚀 Initializing Graphite2 engine...")
    await graphite.initialize()
    console.log("✅ Engine initialized successfully")

    // Get version information
    const version = graphite.getVersion()
    console.log(`📋 Graphite2 Version: ${version.major}.${version.minor}.${version.bugfix}`)

    // Check SIMD support
    console.log(`⚡ SIMD Support: ${graphite.simdAvailable ? "✅ Available" : "❌ Not available"}`)

    console.log()
  } catch (error) {
    console.error("❌ Failed to initialize Graphite2:", error)
    return
  }

  // Test text shaping with different scripts
  const testTexts = [
    {
      name: "English (Latin)",
      text: "Hello, World! This is a test of English text shaping.",
      language: "en",
      script: "latn",
      direction: "ltr" as const
    },
    {
      name: "Arabic (RTL)",
      text: "مرحبا بالعالم! هذا اختبار للنص العربي.",
      language: "ar",
      script: "arab",
      direction: "rtl" as const
    },
    {
      name: "Mixed Content",
      text: "English mixed with العربية and 123 numbers.",
      language: "en",
      script: "latn",
      direction: "auto" as const
    }
  ]

  try {
    // Create a font face (normally from actual font file)
    console.log("📝 Creating font face from sample data...")
    const fontData = createMinimalFont()

    // Note: This will likely fail with minimal font data, but shows the API
    let face: GraphiteFace | null = null
    let font: GraphiteFont | null = null

    try {
      face = graphite.createFace(fontData)
      font = graphite.createFont(12, 72)
      console.log("✅ Font face and font created successfully")
    } catch (error) {
      console.log("⚠️  Font creation failed with minimal data (expected):", error.message)
      console.log("   In real usage, load actual Graphite-enabled font files")
    }

    // Demonstrate character information extraction
    console.log("\n🔤 Character Classification Demo")
    console.log("-".repeat(40))

    const sampleText = "Hello, World! مرحبا"
    for (let i = 0; i < sampleText.length; i++) {
      const char = sampleText[i]
      const charInfo = graphite.getCharInfo(sampleText, i)
      console.log(`'${char}' (U+${charInfo.unicode.toString(16).toUpperCase().padStart(4, '0')}) - Break weight: ${charInfo.breakWeight}`)
    }

    // If we have valid font objects, demonstrate text shaping
    if (face && font && face.isValid && font.isValid) {
      console.log("\n✨ Text Shaping Results")
      console.log("-".repeat(40))

      for (const testCase of testTexts) {
        console.log(`\n📖 ${testCase.name}:`)
        console.log(`   Text: "${testCase.text}"`)
        console.log(`   Language: ${testCase.language}, Script: ${testCase.script}, Direction: ${testCase.direction}`)

        try {
          const shapingResult = await graphite.shapeText(face, font, testCase)

          if (shapingResult.success) {
            console.log(`   ✅ Shaped successfully: ${shapingResult.numGlyphs} glyphs`)
            console.log(`   📏 Total advance: ${shapingResult.totalAdvanceX.toFixed(2)}x, ${shapingResult.totalAdvanceY.toFixed(2)}y`)

            // Show first few glyphs
            const displayGlyphs = shapingResult.glyphs.slice(0, 5)
            displayGlyphs.forEach((glyph, idx) => {
              console.log(`      Glyph ${idx}: ID=${glyph.glyphId}, pos=(${glyph.originX.toFixed(1)}, ${glyph.originY.toFixed(1)}), adv=(${glyph.advanceX.toFixed(1)}, ${glyph.advanceY.toFixed(1)})`)
            })

            if (shapingResult.numGlyphs > 5) {
              console.log(`      ... and ${shapingResult.numGlyphs - 5} more glyphs`)
            }

            // Measure text
            const metrics = await graphite.measureText(face, font, testCase)
            console.log(`   📐 Text metrics: ${metrics.width.toFixed(2)} x ${metrics.height.toFixed(2)}`)
          } else {
            console.log(`   ❌ Shaping failed`)
          }
        } catch (error) {
          console.log(`   ❌ Shaping error: ${error.message}`)
        }
      }
    }

    // Performance demonstration
    console.log("\n⚡ Performance Demonstration")
    console.log("-".repeat(40))

    const performanceText = "The quick brown fox jumps over the lazy dog. ".repeat(100)
    const iterations = 100

    console.log(`Processing ${performanceText.length} characters ${iterations} times...`)

    const startTime = performance.now()
    for (let i = 0; i < iterations; i++) {
      // Process character information
      for (let j = 0; j < Math.min(performanceText.length, 1000); j++) {
        graphite.getCharInfo(performanceText, j)
      }
    }
    const elapsed = performance.now() - startTime

    const charsProcessed = Math.min(performanceText.length, 1000) * iterations
    const charsPerSecond = (charsProcessed / elapsed * 1000).toLocaleString()

    console.log(`✅ Processed ${charsProcessed.toLocaleString()} characters in ${elapsed.toFixed(2)}ms`)
    console.log(`⚡ Performance: ${charsPerSecond} characters/second`)

    // Cleanup
    if (face) {
      face.destroy()
      console.log("🧹 Font face destroyed")
    }
    if (font) {
      font.destroy()
      console.log("🧹 Font destroyed")
    }

  } catch (error) {
    console.error("❌ Demo error:", error)
  } finally {
    graphite.cleanup()
    console.log("🧹 Graphite engine cleanup complete")
  }
}

async function demonstrateSIMDFeatures() {
  console.log("\n🚀 SIMD Features Demonstration")
  console.log("=" + "=".repeat(40))

  const graphite = new Graphite({ simdOptimizations: true })

  try {
    await graphite.initialize()

    if (!graphite.simdAvailable) {
      console.log("⚠️  SIMD not available in this environment")
      console.log("   SIMD requires Chrome 113+ or Edge 113+")
      return
    }

    console.log("✅ SIMD support detected")

    // Demonstrate SIMD performance benefits
    const testStrings = [
      "A".repeat(1000),
      "Hello World! ".repeat(100),
      "مرحبا بالعالم! ".repeat(50),
      "Mixed content with العربية and Latin text. ".repeat(25)
    ]

    for (const testString of testStrings) {
      console.log(`\n📊 Processing "${testString.substring(0, 30)}..." (${testString.length} chars)`)

      const startTime = performance.now()

      // Process character classifications
      const classifications = []
      for (let i = 0; i < testString.length; i++) {
        const charInfo = graphite.getCharInfo(testString, i)
        classifications.push(charInfo.breakWeight)
      }

      const elapsed = performance.now() - startTime
      const charsPerMs = (testString.length / elapsed).toFixed(0)

      console.log(`   ⚡ Performance: ${elapsed.toFixed(2)}ms (${charsPerMs} chars/ms)`)
      console.log(`   📈 Classifications computed: ${classifications.length}`)
    }

  } catch (error) {
    console.error("❌ SIMD demo error:", error)
  } finally {
    graphite.cleanup()
  }
}

async function main() {
  try {
    await demonstrateGraphiteBasics()
    await demonstrateSIMDFeatures()

    console.log("\n🎉 Demo completed successfully!")
    console.log("\n📚 Learn more about Graphite2:")
    console.log("   • Text shaping for complex scripts")
    console.log("   • Contextual ligatures and reordering")
    console.log("   • Advanced typography features")
    console.log("   • https://graphite.sil.org/")

  } catch (error) {
    console.error("❌ Demo failed:", error)
    Deno.exit(1)
  }
}

if (import.meta.main) {
  await main()
}