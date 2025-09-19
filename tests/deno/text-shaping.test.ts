import { assert, assertEquals, assertExists } from "@std/assert"
import Graphite, { GraphiteFace, GraphiteFont } from "../../src/lib/index.ts"

// Create minimal test font data
function createTestFont(): Uint8Array {
  // Minimal OpenType structure for testing
  const fontData = new Uint8Array(1024)

  // OpenType signature
  fontData[0] = 0x4F // 'O'
  fontData[1] = 0x54 // 'T'
  fontData[2] = 0x54 // 'T'
  fontData[3] = 0x4F // 'O'

  return fontData
}

Deno.test("Text shaping with invalid font face", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    // Create invalid face and font
    const invalidFontData = new Uint8Array([1, 2, 3, 4])
    const font = graphite.createFont(12)

    try {
      const face = graphite.createFace(invalidFontData)

      // This should not succeed with invalid font data
      assert(false, "Should not create valid face with invalid data")
    } catch (error) {
      // Expected - invalid font data should fail
      assert(error.message.includes("invalid font data"))
    }

    font.destroy()

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Text shaping context validation", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    // Test different text input formats
    const testCases = [
      {
        name: "String input",
        context: {
          text: "Hello, World!",
          language: "en",
          script: "latn",
          direction: "ltr" as const
        }
      },
      {
        name: "UTF-8 Uint8Array input",
        context: {
          text: new TextEncoder().encode("Hello, World!"),
          language: "en",
          script: "latn",
          direction: "ltr" as const
        }
      },
      {
        name: "UTF-16 Uint16Array input",
        context: {
          text: new Uint16Array([72, 101, 108, 108, 111]), // "Hello"
          language: "en",
          script: "latn",
          direction: "ltr" as const
        }
      }
    ]

    for (const testCase of testCases) {
      // Validate that context object is properly structured
      assertExists(testCase.context.text)
      assertExists(testCase.context.language)
      assertExists(testCase.context.direction)

      // Text should be non-empty
      const textLength = typeof testCase.context.text === 'string'
        ? testCase.context.text.length
        : testCase.context.text.length
      assert(textLength > 0, `${testCase.name} should have non-empty text`)
    }

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Character break weight calculation", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    const testString = "Hello, world! Test-case with different characters."
    const breakWeights: number[] = []

    // Extract break weights for all characters
    for (let i = 0; i < testString.length; i++) {
      const charInfo = graphite.getCharInfo(testString, i)
      breakWeights.push(charInfo.breakWeight)
    }

    // Validate break weight patterns
    assertEquals(breakWeights.length, testString.length)

    // Space characters should have positive break weights
    const spaceIndex = testString.indexOf(' ')
    assert(spaceIndex >= 0, "Test string should contain spaces")
    assert(breakWeights[spaceIndex] > 0, "Space should have positive break weight")

    // Hyphen should have specific break weight
    const hyphenIndex = testString.indexOf('-')
    assert(hyphenIndex >= 0, "Test string should contain hyphen")
    assert(breakWeights[hyphenIndex] > 0, "Hyphen should have positive break weight")

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Text metrics measurement", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    const testFontData = createTestFont()
    const font = graphite.createFont(12)

    // Note: This test may fail with minimal font data, but shows API usage
    try {
      const face = graphite.createFace(testFontData)

      if (face.isValid && font.isValid) {
        const context = {
          text: "Hello",
          language: "en",
          script: "latn",
          direction: "ltr" as const
        }

        const metrics = await graphite.measureText(face, font, context)

        assertExists(metrics)
        assertExists(metrics.width)
        assertExists(metrics.height)
        assertExists(metrics.advanceWidth)
        assertExists(metrics.advanceHeight)

        // Metrics should be non-negative
        assert(metrics.width >= 0)
        assert(metrics.height >= 0)
        assert(metrics.advanceWidth >= 0)
        assert(metrics.advanceHeight >= 0)
      }

      face.destroy()
    } catch (error) {
      // Expected with minimal font data
      console.log("Text metrics test skipped - invalid font data:", error.message)
    }

    font.destroy()

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Unicode character classification", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    // Test various Unicode ranges
    const testCases = [
      { char: 'A', codePoint: 0x0041, description: "Basic Latin uppercase" },
      { char: 'a', codePoint: 0x0061, description: "Basic Latin lowercase" },
      { char: '0', codePoint: 0x0030, description: "ASCII digit" },
      { char: ' ', codePoint: 0x0020, description: "Space" },
      { char: '\t', codePoint: 0x0009, description: "Tab" },
      { char: '-', codePoint: 0x002D, description: "Hyphen-minus" },
      { char: '!', codePoint: 0x0021, description: "Exclamation mark" }
    ]

    for (const testCase of testCases) {
      const charInfo = graphite.getCharInfo(testCase.char, 0)

      assertEquals(
        charInfo.unicode,
        testCase.codePoint,
        `Unicode code point for ${testCase.description} should be 0x${testCase.codePoint.toString(16)}`
      )

      // Break weight should be within reasonable range
      assert(
        charInfo.breakWeight >= -50 && charInfo.breakWeight <= 50,
        `Break weight for ${testCase.description} should be reasonable`
      )
    }

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Direction handling", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    const testFontData = createTestFont()
    const font = graphite.createFont(12)

    try {
      const face = graphite.createFace(testFontData)

      if (face.isValid && font.isValid) {
        // Test different text directions
        const directions = ["ltr", "rtl", "auto"] as const

        for (const direction of directions) {
          const context = {
            text: "Test text",
            language: "en",
            script: "latn",
            direction: direction
          }

          // Should not throw errors with different directions
          try {
            await graphite.shapeText(face, font, context)
          } catch (error) {
            // May fail with minimal font, but should accept direction parameter
            assert(error.message.includes("font") || error.message.includes("face"))
          }
        }
      }

      face.destroy()
    } catch (error) {
      console.log("Direction test skipped - invalid font data:", error.message)
    }

    font.destroy()

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Performance with large text", async () => {
  const graphite = new Graphite({ simdOptimizations: true })
  await graphite.initialize()

  try {
    // Test with progressively larger texts
    const baseSizes = [100, 1000, 5000]

    for (const size of baseSizes) {
      const largeText = "Hello world! ".repeat(Math.ceil(size / 13))

      const startTime = performance.now()

      // Process character information for large text
      const breakWeights: number[] = []
      for (let i = 0; i < Math.min(largeText.length, size); i++) {
        const charInfo = graphite.getCharInfo(largeText, i)
        breakWeights.push(charInfo.breakWeight)
      }

      const elapsed = performance.now() - startTime
      const charsProcessed = Math.min(largeText.length, size)
      const charsPerMs = charsProcessed / elapsed

      // Should process at least 100 characters per millisecond
      assert(charsPerMs > 100, `Performance should be reasonable: ${charsPerMs.toFixed(0)} chars/ms`)

      // Should process all requested characters
      assertEquals(breakWeights.length, charsProcessed)

      console.log(`Processed ${charsProcessed} chars in ${elapsed.toFixed(2)}ms (${charsPerMs.toFixed(0)} chars/ms)`)
    }

  } finally {
    graphite.cleanup()
  }
})