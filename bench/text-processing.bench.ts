import Graphite from "../src/lib/index.ts"

let graphite: Graphite

// Setup before benchmarks
await (async () => {
  graphite = new Graphite({
    simdOptimizations: true,
    maxMemoryMB: 128,
    segmentCaching: true
  })
  await graphite.initialize()
  console.log(`SIMD support: ${graphite.simdAvailable ? 'available' : 'not available'}`)
})()

// Character classification benchmarks
const shortText = "Hello, World!"
const mediumText = "The quick brown fox jumps over the lazy dog. ".repeat(10)
const longText = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(100)
const unicodeText = "Hello مرحبا 你好 こんにちは Здравствуй 🌍".repeat(50)

Deno.bench("Character info - short text (13 chars)", () => {
  for (let i = 0; i < shortText.length; i++) {
    graphite.getCharInfo(shortText, i)
  }
})

Deno.bench("Character info - medium text (450 chars)", () => {
  for (let i = 0; i < mediumText.length; i++) {
    graphite.getCharInfo(mediumText, i)
  }
})

Deno.bench("Character info - long text (5500 chars)", () => {
  for (let i = 0; i < Math.min(longText.length, 1000); i++) {
    graphite.getCharInfo(longText, i)
  }
})

Deno.bench("Character info - Unicode mixed script", () => {
  for (let i = 0; i < Math.min(unicodeText.length, 500); i++) {
    graphite.getCharInfo(unicodeText, i)
  }
})

// Break weight calculation performance
Deno.bench("Break weight calculation - ASCII only", () => {
  const asciiText = "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789"

  for (let i = 0; i < asciiText.length; i++) {
    graphite.getCharInfo(asciiText, i)
  }
})

Deno.bench("Break weight calculation - with punctuation", () => {
  const punctText = "Hello, world! How are you? I'm fine, thank you. Good-bye!"

  for (let i = 0; i < punctText.length; i++) {
    graphite.getCharInfo(punctText, i)
  }
})

// Text processing patterns
Deno.bench("Sequential character processing", () => {
  const text = "Sequential processing test with various characters!@#$%"
  const results: number[] = []

  for (let i = 0; i < text.length; i++) {
    const charInfo = graphite.getCharInfo(text, i)
    results.push(charInfo.breakWeight)
  }
})

Deno.bench("Batch character classification", () => {
  const batchText = "Batch processing of multiple characters simultaneously"
  const classifications: Array<{ unicode: number, breakWeight: number }> = []

  for (let i = 0; i < batchText.length; i++) {
    classifications.push(graphite.getCharInfo(batchText, i))
  }
})

// Memory usage patterns
Deno.bench("Font creation and destruction", () => {
  const font = graphite.createFont(12)
  font.destroy()
})

Deno.bench("Multiple font sizes", () => {
  const fonts = [
    graphite.createFont(8),
    graphite.createFont(12),
    graphite.createFont(16),
    graphite.createFont(24),
    graphite.createFont(32)
  ]

  fonts.forEach(font => font.destroy())
})

// Version info access (should be cached)
Deno.bench("Version info retrieval", () => {
  const version = graphite.getVersion()
  // Ensure we actually use the result
  const versionString = `${version.major}.${version.minor}.${version.bugfix}`
  versionString.length // Use the result
})

// SIMD-specific benchmarks if available
if (graphite.simdAvailable) {
  Deno.bench("SIMD-optimized processing - large text", () => {
    const simdText = "SIMD optimization test with repeated patterns. ".repeat(20)

    for (let i = 0; i < Math.min(simdText.length, 500); i++) {
      graphite.getCharInfo(simdText, i)
    }
  })

  Deno.bench("SIMD character classification patterns", () => {
    // Test patterns that benefit from SIMD
    const patterns = [
      "AAAAAAAAAAAAAAAA", // Repeated characters
      "0123456789012345", // Sequential digits
      "                ", // All spaces
      "abcdefghijklmnop"  // Sequential letters
    ]

    patterns.forEach(pattern => {
      for (let i = 0; i < pattern.length; i++) {
        graphite.getCharInfo(pattern, i)
      }
    })
  })
}

// Text complexity benchmarks
Deno.bench("Simple Latin text processing", () => {
  const latinText = "The quick brown fox jumps over the lazy dog."

  for (let i = 0; i < latinText.length; i++) {
    graphite.getCharInfo(latinText, i)
  }
})

Deno.bench("Mixed script text processing", () => {
  const mixedText = "English العربية 中文 русский ελληνικά"

  for (let i = 0; i < mixedText.length; i++) {
    graphite.getCharInfo(mixedText, i)
  }
})

// Realistic usage patterns
Deno.bench("Document processing simulation", () => {
  const documentText = `
    Graphite2 is a re-engineering of the original Graphite engine.
    It provides rendering capabilities for complex non-Roman writing systems.
    This includes contextual shaping, ligatures, reordering, split glyphs,
    bidirectionality, stacking diacritics, complex positioning, and
    automatic diacritic collision avoidance.
  `.trim()

  // Simulate document processing by analyzing line break opportunities
  const breakPoints: number[] = []

  for (let i = 0; i < Math.min(documentText.length, 300); i++) {
    const charInfo = graphite.getCharInfo(documentText, i)
    if (charInfo.breakWeight > 0) {
      breakPoints.push(i)
    }
  }
})

// Cleanup after benchmarks
globalThis.addEventListener("unload", () => {
  graphite?.cleanup()
})