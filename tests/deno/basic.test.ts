import { assert, assertEquals, assertExists } from "@std/assert"
import Graphite from "../../src/lib/index.ts"

Deno.test("Graphite2 initialization", async () => {
  const graphite = new Graphite()

  // Should not be initialized initially
  assert(!graphite.isInitialized())

  await graphite.initialize()

  // Should be initialized after calling initialize()
  assertExists(graphite)
  assert(graphite.isInitialized())

  graphite.cleanup()
})

Deno.test("Graphite2 version information", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    const version = graphite.getVersion()

    assertExists(version)
    assertExists(version.major)
    assertExists(version.minor)
    assertExists(version.bugfix)

    // Version should be reasonable numbers
    assert(version.major >= 1 && version.major <= 10)
    assert(version.minor >= 0 && version.minor <= 20)
    assert(version.bugfix >= 0 && version.bugfix <= 100)

  } finally {
    graphite.cleanup()
  }
})

Deno.test("SIMD support detection", async () => {
  const graphite = new Graphite({ simdOptimizations: true })
  await graphite.initialize()

  try {
    // SIMD availability should be a boolean
    const simdAvailable = graphite.simdAvailable
    assert(typeof simdAvailable === 'boolean')

    // Log the result for debugging
    console.log(`SIMD support: ${simdAvailable ? 'available' : 'not available'}`)

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Character information extraction", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    // Test basic Latin characters
    const testString = "Hello, World!"

    for (let i = 0; i < testString.length; i++) {
      const charInfo = graphite.getCharInfo(testString, i)

      assertExists(charInfo)
      assertExists(charInfo.unicode)
      assertExists(charInfo.breakWeight)

      // Unicode should match the character
      assertEquals(charInfo.unicode, testString.codePointAt(i))

      // Break weight should be reasonable
      assert(charInfo.breakWeight >= -50 && charInfo.breakWeight <= 50)
    }

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Character classification for different scripts", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    // Test different character types
    const testCases = [
      { char: ' ', expectedWeight: 10, description: 'space' },
      { char: 'A', expectedWeight: 30, description: 'Latin letter' },
      { char: 'a', expectedWeight: 30, description: 'Latin lowercase' },
      { char: '-', expectedWeight: 15, description: 'hyphen' },
      { char: '1', expectedWeight: 30, description: 'digit' }
    ]

    for (const testCase of testCases) {
      const charInfo = graphite.getCharInfo(testCase.char, 0)

      assertEquals(
        charInfo.breakWeight,
        testCase.expectedWeight,
        `Break weight for ${testCase.description} should be ${testCase.expectedWeight}`
      )
    }

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Font face creation with invalid data", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    const invalidFontData = new Uint8Array([1, 2, 3, 4])

    // Should throw error with invalid font data
    try {
      const face = graphite.createFace(invalidFontData)
      face.destroy() // Should not reach here
      assert(false, "Expected error when creating face with invalid data")
    } catch (error) {
      assert(error.message.includes("invalid font data"))
    }

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Font creation", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  try {
    // Create font with different sizes
    const font12 = graphite.createFont(12)
    const font24 = graphite.createFont(24)

    assert(font12.isValid)
    assert(font24.isValid)

    // Different fonts should have different handles
    assert(font12.handle !== font24.handle)

    font12.destroy()
    font24.destroy()

    assert(!font12.isValid)
    assert(!font24.isValid)

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Graphite options configuration", async () => {
  const options = {
    simdOptimizations: false,
    maxMemoryMB: 256,
    segmentCaching: false
  }

  const graphite = new Graphite(options)
  await graphite.initialize()

  try {
    // Should initialize successfully with custom options
    assert(graphite.isInitialized())

  } finally {
    graphite.cleanup()
  }
})

Deno.test("Multiple initialization calls", async () => {
  const graphite = new Graphite()

  // First initialization
  await graphite.initialize()
  assert(graphite.isInitialized())

  // Second initialization should be safe (no-op)
  await graphite.initialize()
  assert(graphite.isInitialized())

  graphite.cleanup()
  assert(!graphite.isInitialized())

  // Should be able to re-initialize after cleanup
  await graphite.initialize()
  assert(graphite.isInitialized())

  graphite.cleanup()
})

Deno.test("Error handling for uninitialized operations", async () => {
  const graphite = new Graphite()

  // Operations should throw when not initialized
  try {
    graphite.getVersion()
    assert(false, "Expected error for getVersion() when not initialized")
  } catch (error) {
    assert(error.message.includes("not initialized"))
  }

  try {
    graphite.createFont(12)
    assert(false, "Expected error for createFont() when not initialized")
  } catch (error) {
    assert(error.message.includes("not initialized"))
  }
})

Deno.test("Memory cleanup validation", async () => {
  const graphite = new Graphite()
  await graphite.initialize()

  // Create and destroy multiple objects to test cleanup
  for (let i = 0; i < 10; i++) {
    const font = graphite.createFont(12 + i)
    assert(font.isValid)
    font.destroy()
    assert(!font.isValid)
  }

  // Final cleanup
  graphite.cleanup()
  assert(!graphite.isInitialized())
})